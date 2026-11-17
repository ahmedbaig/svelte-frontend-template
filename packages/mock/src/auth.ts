import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  ACCESS_TTL_S,
  COOKIE_ACCESS,
  COOKIE_REFRESH,
  EVENT_SESSION_CHANGED,
  EVENT_SESSION_REVOKED,
  HISTORY_SIZE,
  MOCK_LOGIN,
  PATH_AUTH,
  REFRESH_TTL_S
} from './constants.ts';
import type { EventHub } from './events.ts';
import { cookies, errors, header } from './http.ts';
import type { MockAccount, MockPastSession, MockSession, User } from './types.ts';

function cookie(name: string, value: string, path: string, maxAge: number): string {
  return `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax`;
}

function describeAgent(req: IncomingMessage): { device: string; browser: string } {
  const agent = header(req, 'user-agent') ?? '';
  const device = /iphone|android/i.test(agent) ? 'Phone' : /mac/i.test(agent) ? 'Mac' : 'Computer';
  const browser = /firefox/i.test(agent)
    ? 'Firefox'
    : /edg\//i.test(agent)
      ? 'Edge'
      : /chrome/i.test(agent)
        ? 'Chrome'
        : /safari/i.test(agent)
          ? 'Safari'
          : 'Browser';
  return { device, browser };
}

export function sessionTopic(sid: string): string {
  return `sid:${sid}`;
}

export function createAuthStore(
  hub: EventHub,
  accessTtlS = ACCESS_TTL_S,
  now: () => number = Date.now
) {
  const sessions = new Map<string, MockSession>();
  const history = new Map<string, MockPastSession[]>();
  const accounts = new Map<string, MockAccount>();
  let nextId = 1;

  const iso = () => new Date(now()).toISOString();

  function addAccount(
    input: Omit<MockAccount, 'user' | 'createdAt' | 'lastLoginAt'> & {
      user: Omit<User, 'id'>;
    }
  ): MockAccount {
    const id = String(nextId++);
    const account: MockAccount = {
      ...input,
      user: { ...input.user, id },
      createdAt: iso(),
      lastLoginAt: null
    };
    accounts.set(id, account);
    return account;
  }

  addAccount({
    user: {
      email: MOCK_LOGIN.email,
      name: MOCK_LOGIN.name,
      roles: MOCK_LOGIN.roles,
      features: MOCK_LOGIN.features
    },
    password: MOCK_LOGIN.password,
    disabled: false
  });

  function toInfo(session: MockSession, current?: string) {
    return {
      sid: session.sid,
      device: session.device,
      browser: session.browser,
      ip: session.ip,
      createdAt: session.createdAt,
      lastSeenAt: session.lastSeenAt,
      current: session.sid === current
    };
  }

  function issue(res: ServerResponse, session: MockSession) {
    session.accessToken = randomUUID();
    session.refreshToken = randomUUID();
    session.accessExpiresAt = now() + accessTtlS * 1000;
    session.lastSeenAt = iso();
    res.setHeader('Set-Cookie', [
      cookie(COOKIE_ACCESS, `${session.sid}.${session.accessToken}`, '/', accessTtlS),
      cookie(COOKIE_REFRESH, `${session.sid}.${session.refreshToken}`, PATH_AUTH, REFRESH_TTL_S)
    ]);
    return {
      user: session.user,
      session: toInfo(session, session.sid),
      tokens: { accessExpiresIn: String(accessTtlS), refreshExpiresIn: String(REFRESH_TTL_S) }
    };
  }

  function find(req: IncomingMessage, name: string): MockSession | undefined {
    const [sid, token] = (cookies(req)[name] ?? '').split('.');
    const session = sid ? sessions.get(sid) : undefined;
    const expected = name === COOKIE_ACCESS ? session?.accessToken : session?.refreshToken;
    return session && token && token === expected ? session : undefined;
  }

  function end(session: MockSession, reason: string): void {
    sessions.delete(session.sid);
    const past = history.get(session.user.id) ?? [];
    past.unshift({
      device: session.device,
      browser: session.browser,
      ip: session.ip,
      createdAt: session.createdAt,
      endedAt: iso(),
      reason
    });
    history.set(session.user.id, past.slice(0, HISTORY_SIZE));
    hub.publish(sessionTopic(session.sid), EVENT_SESSION_REVOKED, {
      type: EVENT_SESSION_REVOKED,
      sid: session.sid,
      reason
    });
  }

  function forUser(userId: string): MockSession[] {
    return [...sessions.values()].filter((session) => session.user.id === userId);
  }

  function account(userId: string): MockAccount {
    const found = accounts.get(userId);
    if (!found) throw errors.notFound('User');
    return found;
  }

  return {
    accounts,

    start(req: IncomingMessage, res: ServerResponse, user: User) {
      const { device, browser } = describeAgent(req);
      const session: MockSession = {
        sid: randomUUID(),
        user,
        device,
        browser,
        ip: '127.0.0.1',
        createdAt: iso(),
        lastSeenAt: iso(),
        accessToken: '',
        accessExpiresAt: 0,
        refreshToken: ''
      };
      sessions.set(session.sid, session);
      const stored = accounts.get(user.id);
      if (stored) stored.lastLoginAt = iso();
      return issue(res, session);
    },

    login(req: IncomingMessage, res: ServerResponse, email: string, password: string) {
      const match = [...accounts.values()].find(
        (item) => item.user.email === email.trim().toLowerCase()
      );
      if (!match || match.password !== password) throw errors.credentials();
      if (match.disabled) throw errors.disabled();
      return this.start(req, res, match.user);
    },

    loginAs(req: IncomingMessage, res: ServerResponse, userId: string) {
      const match = account(userId);
      if (match.disabled) throw errors.disabled();
      return this.start(req, res, match.user);
    },

    refresh(req: IncomingMessage, res: ServerResponse) {
      const session = find(req, COOKIE_REFRESH);
      if (!session) throw errors.signInAgain();
      const issued = issue(res, session);
      return { user: issued.user, tokens: issued.tokens };
    },

    caller(req: IncomingMessage): MockSession {
      const [sid] = (cookies(req)[COOKIE_ACCESS] ?? '').split('.');
      const session = find(req, COOKIE_ACCESS);
      if (!session) throw sid && !sessions.has(sid) ? errors.revoked() : errors.unauthorized();
      if (session.accessExpiresAt <= now()) throw errors.expired();
      return session;
    },

    current(req: IncomingMessage) {
      const session = this.caller(req);
      return { user: session.user, session: toInfo(session, session.sid) };
    },

    logout(req: IncomingMessage, res: ServerResponse) {
      const session = find(req, COOKIE_ACCESS) ?? find(req, COOKIE_REFRESH);
      if (session) end(session, 'signed out');
      res.setHeader('Set-Cookie', [
        cookie(COOKIE_ACCESS, '', '/', 0),
        cookie(COOKIE_REFRESH, '', PATH_AUTH, 0)
      ]);
    },

    list(caller: MockSession) {
      return {
        sessions: forUser(caller.user.id).map((session) => toInfo(session, caller.sid)),
        history: history.get(caller.user.id) ?? []
      };
    },

    revoke(caller: MockSession, sid: string) {
      const target = sessions.get(sid);
      if (!target || (target.user.id !== caller.user.id && !caller.user.roles.includes('admin'))) {
        throw errors.notFound('Session');
      }
      end(target, target.sid === caller.sid ? 'signed out' : 'revoked');
    },

    revokeOthers(caller: MockSession, reason = 'revoked') {
      const others = forUser(caller.user.id).filter((session) => session.sid !== caller.sid);
      others.forEach((session) => end(session, reason));
      return others.length;
    },

    revokeAll(userId: string, reason = 'revoked') {
      const all = forUser(userId);
      all.forEach((session) => end(session, reason));
      return all.length;
    },

    changePassword(caller: MockSession, current: string, next: string) {
      const stored = account(caller.user.id);
      if (stored.password !== current) throw errors.wrongPassword();
      stored.password = next;
      return this.revokeOthers(caller, 'password changed');
    },

    addAccount,
    account,

    updateUser(user: User) {
      const stored = account(user.id);
      stored.user = user;
      const live = forUser(user.id);
      live.forEach((session) => {
        session.user = user;
        hub.publish(sessionTopic(session.sid), EVENT_SESSION_CHANGED, {
          type: EVENT_SESSION_CHANGED,
          sid: session.sid
        });
      });
      return live.length;
    }
  };
}

export type AuthStore = ReturnType<typeof createAuthStore>;
