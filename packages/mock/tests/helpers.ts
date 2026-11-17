import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createMockApi } from '../src/api.ts';

export const WRITE = { 'Content-Type': 'application/json', 'X-Dashboard-Request': '1' };

export async function startMock(): Promise<{ base: string; stop: () => Promise<void> }> {
  const api = createMockApi({ pingMs: 60_000 });
  const server: Server = createServer((req, res) => {
    void api.handle(req, res, () => {
      res.statusCode = 404;
      res.end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    stop: () => new Promise((resolve) => server.close(() => resolve()))
  };
}

export function jar(res: Response): string {
  return res.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
}

export async function devLogin(base: string, features: string[]): Promise<string> {
  const res = await fetch(`${base}/api/v1/session/dev-login`, {
    method: 'POST',
    headers: WRITE,
    body: JSON.stringify({ email: 'dev@example.test', name: 'Dev', roles: [], features })
  });
  return jar(res);
}
