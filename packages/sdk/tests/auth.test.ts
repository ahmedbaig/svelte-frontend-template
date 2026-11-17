import { describe, expect, it, vi } from 'vitest';
import {
  CSRF_HEADER,
  LockedRefresher,
  Session,
  REFRESHED_AT_KEY,
  REFRESH_PATH,
  authApi,
  createApiClient,
  type LockManagerLike,
  type StorageLike
} from '../src';

function json(status: number, body: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

function memoryStorage(): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value)
  };
}

function serialLocks(): LockManagerLike {
  let tail: Promise<unknown> = Promise.resolve();
  return {
    request<T>(_name: string, callback: () => Promise<T>): Promise<T> {
      const run = tail.then(callback);
      tail = run.catch(() => undefined);
      return run;
    }
  };
}

const refreshed = {
  user: { id: '1', email: 'a@b.c', name: 'A', roles: [], features: [] },
  tokens: { accessExpiresIn: 600, refreshExpiresIn: 604800 }
};

describe('client', () => {
  it('sends the CSRF header on writes only', async () => {
    const seen: Record<string, string | null> = {};
    const client = createApiClient({
      fetch: async (_url, init) => {
        seen[String(init?.method)] = new Headers(init?.headers).get(CSRF_HEADER);
        return json(200, {});
      }
    });
    await client.get('/x');
    await client.post('/x', {});
    expect(seen).toEqual({ GET: null, POST: '1' });
  });

  it('refreshes once on 401 and retries the request', async () => {
    const calls: string[] = [];
    let signedIn = false;
    const client = createApiClient({
      fetch: async (url) => {
        const path = new URL(String(url), 'http://x').pathname;
        calls.push(path);
        if (path === REFRESH_PATH) {
          signedIn = true;
          return json(200, refreshed);
        }
        return signedIn
          ? json(200, { ok: true })
          : json(401, { errors: [{ code: 'E401-1', message: 'no' }] });
      }
    });
    const refresher = new LockedRefresher(authApi(client), { locks: null, storage: null });
    client.onUnauthorized(() => refresher.refresh());
    await expect(client.get('/api/v1/session')).resolves.toEqual({ ok: true });
    refresher.stop();
    expect(calls).toEqual(['/api/v1/session', REFRESH_PATH, '/api/v1/session']);
  });
});

describe('LockedRefresher', () => {
  it('lets only one tab refresh when several wait on the lock', async () => {
    const storage = memoryStorage();
    const locks = serialLocks();
    let clock = 1000;
    const refresh = vi.fn(async () => {
      clock += 10;
      return refreshed;
    });
    const api = { refresh } as unknown as ReturnType<typeof authApi>;
    const tabA = new LockedRefresher(api, { locks, storage, now: () => clock });
    const tabB = new LockedRefresher(api, { locks, storage, now: () => clock });
    const results = await Promise.all([tabA.refresh(), tabB.refresh()]);
    tabA.stop();
    tabB.stop();
    expect(results).toEqual([true, true]);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(storage.data.get(REFRESHED_AT_KEY)).toBe('1010');
  });

  it('signs out when the refresh token is rejected', async () => {
    const onExpired = vi.fn();
    const client = createApiClient({
      fetch: async () => json(401, { errors: [{ code: 'E401-1', message: 'Sign in again' }] })
    });
    const refresher = new LockedRefresher(authApi(client), {
      locks: null,
      storage: null,
      onExpired
    });
    await expect(refresher.refresh()).resolves.toBe(false);
    expect(onExpired).toHaveBeenCalledOnce();
  });
});

describe('Session', () => {
  it('does not refresh when the login itself returns 401', async () => {
    const calls: string[] = [];
    const client = createApiClient({
      fetch: async (url) => {
        calls.push(new URL(String(url), 'http://x').pathname);
        return json(401, { errors: [{ code: 'E401-1', message: 'Email or password is wrong' }] });
      }
    });
    const session = new Session(client, { mode: 'password' });
    await session.login({ email: 'a@b.c', password: 'x' });
    expect(calls).toEqual(['/api/v1/auth/login']);
    expect(session.status).toBe('signed-out');
    expect(session.error?.message).toBe('Email or password is wrong');
  });

  it('signs out when the server revokes the session', async () => {
    let revoke: ((event: { type: string; sid: string; reason?: string }) => void) | undefined;
    const client = createApiClient({
      fetch: async () =>
        json(200, {
          user: { id: '1', email: 'a@b.c', name: 'A', roles: [], features: [] },
          session: null
        })
    });
    const session = new Session(client, {
      mode: 'dev',
      watch: (handlers) => {
        revoke = handlers.revoked;
        return { close: () => undefined };
      }
    });
    await session.load();
    expect(session.status).toBe('signed-in');
    revoke?.({ type: 'session.revoked', sid: 's1', reason: 'revoked' });
    expect(session.status).toBe('signed-out');
    expect(session.revokedReason).toBe('revoked');
  });
});
