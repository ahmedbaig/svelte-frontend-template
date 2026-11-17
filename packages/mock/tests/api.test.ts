import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MOCK_LOGIN } from '../src/constants.ts';
import { WRITE, jar, startMock } from './helpers.ts';

let base = '';
let stop: () => Promise<void>;

beforeAll(async () => {
  ({ base, stop } = await startMock());
});

afterAll(() => stop());

describe('mock api core', () => {
  it('returns 401 with the error envelope when signed out', async () => {
    const res = await fetch(`${base}/api/v1/session`, { headers: { 'X-Request-ID': 'req-1' } });
    const body = await res.json();

    expect(res.status).toBe(401);
    expect(res.headers.get('x-request-id')).toBe('req-1');
    expect(body).toMatchObject({ requestId: 'req-1', errors: [{ code: 'E401-1' }] });
  });

  it('blocks writes without the dashboard request header', async () => {
    const res = await fetch(`${base}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: MOCK_LOGIN.email, password: MOCK_LOGIN.password })
    });

    expect(res.status).toBe(403);
  });

  it('logs in with a password, refreshes once and rejects reuse like edge', async () => {
    const res = await fetch(`${base}/api/v1/auth/login`, {
      method: 'POST',
      headers: WRITE,
      body: JSON.stringify({ email: MOCK_LOGIN.email, password: MOCK_LOGIN.password })
    });
    const body = await res.json();
    const cookies = jar(res);

    expect(res.status).toBe(200);
    expect(body).toMatchObject({
      user: { email: MOCK_LOGIN.email },
      tokens: { accessExpiresIn: '600' }
    });
    expect(cookies).toMatch(/^access=.+; refresh=.+$/);

    const session = await fetch(`${base}/api/v1/session`, { headers: { cookie: cookies } });
    expect(session.status).toBe(200);

    const refreshed = await fetch(`${base}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { ...WRITE, cookie: cookies }
    });
    expect(refreshed.status).toBe(200);

    const reused = await fetch(`${base}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { ...WRITE, cookie: cookies }
    });
    expect(reused.status).toBe(401);
  });

  it('rejects a wrong password', async () => {
    const res = await fetch(`${base}/api/v1/auth/login`, {
      method: 'POST',
      headers: WRITE,
      body: JSON.stringify({ email: MOCK_LOGIN.email, password: 'nope' })
    });
    expect(res.status).toBe(401);
  });

  it('signs out and clears the cookies', async () => {
    const login = await fetch(`${base}/api/v1/auth/login`, {
      method: 'POST',
      headers: WRITE,
      body: JSON.stringify({ email: MOCK_LOGIN.email, password: MOCK_LOGIN.password })
    });
    const cookies = jar(login);
    const out = await fetch(`${base}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { ...WRITE, cookie: cookies }
    });
    expect(out.status).toBe(200);
    const after = await fetch(`${base}/api/v1/session`, { headers: { cookie: cookies } });
    expect(after.status).toBe(401);
  });

  it('lists sessions, revokes others and keeps a history', async () => {
    const login = () =>
      fetch(`${base}/api/v1/auth/login`, {
        method: 'POST',
        headers: WRITE,
        body: JSON.stringify({ email: MOCK_LOGIN.email, password: MOCK_LOGIN.password })
      }).then(jar);
    const mine = await login();
    const other = await login();

    const list = await fetch(`${base}/api/v1/auth/sessions`, { headers: { cookie: mine } });
    const body = (await list.json()) as { sessions: { current: boolean }[] };
    expect(body.sessions.filter((s) => s.current)).toHaveLength(1);

    const revoked = await fetch(`${base}/api/v1/auth/sessions/revoke-others`, {
      method: 'POST',
      headers: { ...WRITE, cookie: mine }
    });
    expect(((await revoked.json()) as { revoked: number }).revoked).toBeGreaterThanOrEqual(1);

    const gone = await fetch(`${base}/api/v1/session`, { headers: { cookie: other } });
    expect(gone.status).toBe(401);

    const after = await fetch(`${base}/api/v1/auth/sessions`, { headers: { cookie: mine } });
    const history = (await after.json()) as { sessions: unknown[]; history: { reason: string }[] };
    expect(history.sessions).toHaveLength(1);
    expect(history.history[0]?.reason).toBe('revoked');
  });

  it('checks the current password before changing it', async () => {
    const cookie = await fetch(`${base}/api/v1/auth/login`, {
      method: 'POST',
      headers: WRITE,
      body: JSON.stringify({ email: MOCK_LOGIN.email, password: MOCK_LOGIN.password })
    }).then(jar);
    const wrong = await fetch(`${base}/api/v1/auth/password`, {
      method: 'PUT',
      headers: { ...WRITE, cookie },
      body: JSON.stringify({ currentPassword: 'nope', newPassword: 'a-long-new-password' })
    });
    expect(wrong.status).toBe(422);
  });
});
