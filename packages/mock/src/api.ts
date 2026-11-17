import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createAuthStore, sessionTopic } from './auth.ts';
import {
  CSRF_HEADER,
  MIN_PASSWORD_LENGTH,
  PATH_DEV_LOGIN,
  PATH_EVENTS,
  PATH_LOGIN,
  PATH_LOGOUT,
  PATH_PASSWORD,
  PATH_REFRESH,
  PATH_REVOKE_OTHERS,
  PATH_SESSION,
  PATH_SESSIONS
} from './constants.ts';
import { createEventHub } from './events.ts';
import { createFeatures } from './features/index.ts';
import { MockError, errors, header, readJson, sendEmpty, sendError, sendJson } from './http.ts';
import type { FieldError, MockApiOptions, MockCall, Next, RequestContext, User } from './types.ts';

const SAFE = ['GET', 'HEAD', 'OPTIONS'];

export function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

export function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function hasScope(user: User, scope: string): boolean {
  const [area] = scope.split(':');
  return [scope, `${area}:*`, '*'].some((feature) => user.features.includes(feature));
}

export function required(body: Record<string, unknown>, fields: Record<string, string>): void {
  const missing: FieldError[] = Object.entries(fields)
    .filter(([field]) => !text(body[field]))
    .map(([field, message]) => ({ field, rule: 'required', message }));
  if (missing.length > 0) throw errors.validation(missing);
}

export function createMockApi(options: MockApiOptions = {}) {
  const hub = createEventHub({ pingMs: options.pingMs });
  const auth = createAuthStore(hub, options.accessTtlS, options.now);
  const features = createFeatures();

  async function devLogin(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const body = await readJson(req);
    const email = text(body.email);
    if (!email.includes('@')) {
      throw errors.validation([{ field: 'email', rule: 'email', message: 'Enter a valid email' }]);
    }
    const user: User = {
      id: randomUUID(),
      email,
      name: text(body.name) || email,
      roles: strings(body.roles),
      features: strings(body.features)
    };
    const issued = auth.start(req, res, user);
    sendJson(res, 200, { user: issued.user, session: issued.session });
  }

  async function login(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const body = await readJson(req);
    required(body, { email: 'Enter your email', password: 'Enter your password' });
    sendJson(res, 200, auth.login(req, res, text(body.email), String(body.password)));
  }

  async function changePassword(call: MockCall): Promise<void> {
    const body = await readJson(call.req);
    required(body, {
      currentPassword: 'Enter your current password',
      newPassword: 'Enter a new password'
    });
    if (String(body.newPassword).length < MIN_PASSWORD_LENGTH) {
      throw errors.validation([
        {
          field: 'newPassword',
          rule: 'min',
          message: `Use at least ${MIN_PASSWORD_LENGTH} characters`
        }
      ]);
    }
    auth.changePassword(call.caller(), String(body.currentPassword), String(body.newPassword));
    sendJson(call.res, 200, {});
  }

  async function core(call: MockCall): Promise<boolean> {
    const { req, res, method, path, url } = call;
    const only = (expected: string) => {
      if (method !== expected) throw errors.method();
    };

    switch (path) {
      case PATH_SESSION:
        if (method === 'DELETE') {
          auth.logout(req, res);
          sendEmpty(res);
          return true;
        }
        only('GET');
        sendJson(res, 200, auth.current(req));
        return true;
      case PATH_DEV_LOGIN:
        only('POST');
        await devLogin(req, res);
        return true;
      case PATH_LOGIN:
        only('POST');
        await login(req, res);
        return true;
      case PATH_REFRESH:
        only('POST');
        sendJson(res, 200, auth.refresh(req, res));
        return true;
      case PATH_LOGOUT:
        only('POST');
        auth.logout(req, res);
        sendJson(res, 200, {});
        return true;
      case PATH_EVENTS: {
        only('GET');
        const session = call.caller();
        const topics = (url.searchParams.get('topics') ?? '').split(',').filter(Boolean);
        hub.subscribe(req, res, [...topics, sessionTopic(session.sid)]);
        return true;
      }
      case PATH_SESSIONS:
        only('GET');
        sendJson(res, 200, auth.list(call.caller()));
        return true;
      case PATH_REVOKE_OTHERS:
        only('POST');
        sendJson(res, 200, { revoked: auth.revokeOthers(call.caller()) });
        return true;
      case PATH_PASSWORD:
        only('PUT');
        await changePassword(call);
        return true;
    }

    const revoke = new RegExp(`^${PATH_SESSIONS}/([^/]+)$`).exec(path);
    if (revoke?.[1]) {
      only('DELETE');
      auth.revoke(call.caller(), decodeURIComponent(revoke[1]));
      sendJson(res, 200, {});
      return true;
    }
    return false;
  }

  async function route(
    req: IncomingMessage,
    res: ServerResponse,
    url: URL,
    ctx: RequestContext
  ): Promise<void> {
    const method = req.method ?? 'GET';
    const path = url.pathname.replace(/\/+$/, '');
    if (!SAFE.includes(method) && !header(req, CSRF_HEADER)) throw errors.csrf();

    const call: MockCall = {
      req,
      res,
      url,
      method,
      path,
      ctx,
      hub,
      auth,
      caller: () => auth.caller(req),
      requireScope: (scope) => {
        const { user } = auth.caller(req);
        if (!hasScope(user, scope)) throw errors.forbidden(scope);
        return user;
      },
      requireRole: (role) => {
        const session = auth.caller(req);
        if (!session.user.roles.includes(role)) throw errors.role(role);
        return session;
      }
    };
    if (await core(call)) return;
    for (const feature of features) {
      if (await feature(call)) return;
    }
    throw errors.route();
  }

  async function handle(req: IncomingMessage, res: ServerResponse, next: Next): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://mock.invalid');
    if (!url.pathname.startsWith('/api/')) return next();

    const ctx: RequestContext = {
      requestId: header(req, 'x-request-id') ?? randomUUID(),
      correlationId: header(req, 'x-correlation-id') ?? randomUUID()
    };
    res.setHeader('X-Request-ID', ctx.requestId);
    res.setHeader('X-Correlation-ID', ctx.correlationId);

    try {
      await route(req, res, url, ctx);
    } catch (error) {
      if (error instanceof MockError) return sendError(res, ctx, error);
      sendError(
        res,
        ctx,
        new MockError(500, {
          code: 'E500-1',
          message: 'Unexpected mock error',
          supportActions: [String(error)]
        })
      );
    }
  }

  return { handle, hub, auth };
}
