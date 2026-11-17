import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ErrorItem, FieldError, RequestContext } from './types.ts';

export class MockError extends Error {
  readonly status: number;
  readonly item: ErrorItem;

  constructor(status: number, item: ErrorItem) {
    super(item.message);
    this.status = status;
    this.item = item;
  }
}

export const errors = {
  unauthorized: () =>
    new MockError(401, {
      code: 'E401-1',
      message: 'Sign in to continue',
      customerActions: ['Sign in again']
    }),
  expired: () =>
    new MockError(401, {
      code: 'E401-2',
      message: 'Your session expired',
      customerActions: ['Sign in again']
    }),
  revoked: () =>
    new MockError(401, {
      code: 'E401-1',
      message: 'This session was signed out',
      customerActions: ['Sign in again']
    }),
  credentials: () =>
    new MockError(401, {
      code: 'E401-1',
      message: 'Email or password is wrong',
      customerActions: ['Sign in and try again']
    }),
  signInAgain: () =>
    new MockError(401, {
      code: 'E401-1',
      message: 'Sign in again',
      customerActions: ['Sign in again']
    }),
  disabled: () => new MockError(403, { code: 'E403-1', message: 'This account is disabled' }),
  wrongPassword: () =>
    new MockError(422, {
      code: 'E422-1',
      message: 'Validation failed',
      fields: [{ field: 'currentPassword', rule: 'match', message: 'Current password is wrong' }]
    }),
  role: (role: string) =>
    new MockError(403, {
      code: 'E403-1',
      message: `Needs the ${role} role`,
      customerActions: ['Ask an admin for access']
    }),
  forbidden: (scope: string) =>
    new MockError(403, {
      code: 'E403-1',
      message: `Missing scope ${scope}`,
      customerActions: ['Ask an admin for access'],
      supportActions: [`Grant the ${scope} feature to the user`]
    }),
  notFound: (what: string) =>
    new MockError(404, {
      code: 'E404-1',
      message: `${what} not found`,
      customerActions: ['Refresh the list and try again']
    }),
  badJson: () =>
    new MockError(400, {
      code: 'E400-1',
      message: 'Request body is not valid JSON',
      supportActions: ['Send a JSON body with Content-Type application/json']
    }),
  badRequest: (fields: FieldError[]) =>
    new MockError(400, {
      code: 'E400-2',
      message: 'Invalid request',
      customerActions: ['Fix the request and try again'],
      fields
    }),
  validation: (fields: FieldError[]) =>
    new MockError(422, {
      code: 'E422-1',
      message: 'Validation failed',
      customerActions: ['Fix the highlighted fields and try again'],
      supportActions: ['Check the request body against the API schema'],
      fields
    }),
  csrf: () =>
    new MockError(403, {
      code: 'E403-2',
      message: 'Missing X-Dashboard-Request header',
      supportActions: ['Send X-Dashboard-Request: 1 on every write']
    }),
  route: () => new MockError(404, { code: 'E404-0', message: 'Route not found' }),
  method: () => new MockError(405, { code: 'E405-1', message: 'Method not allowed' })
};

export function header(req: IncomingMessage, name: string): string | undefined {
  const value = req.headers[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}

export function cookies(req: IncomingMessage): Record<string, string> {
  return Object.fromEntries(
    (header(req, 'cookie') ?? '')
      .split(';')
      .map((part) => part.trim().split('='))
      .filter((pair): pair is [string, string] => pair.length === 2 && !!pair[0])
      .map(([key, value]) => [key, decodeURIComponent(value)])
  );
}

export async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return {};
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
  } catch {
    throw errors.badJson();
  }
  throw errors.badJson();
}

export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

export function sendEmpty(res: ServerResponse): void {
  res.statusCode = 204;
  res.end();
}

export function sendError(res: ServerResponse, ctx: RequestContext, error: MockError): void {
  sendJson(res, error.status, {
    requestId: ctx.requestId,
    correlationId: ctx.correlationId,
    errors: [error.item]
  });
}
