import { createReadStream, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';
import { createMockApi } from './api.ts';
import { CONTENT_TYPES, MODULE_BASE } from './constants.ts';
import type { MockPluginOptions, ServeModuleOptions } from './types.ts';

export { createMockApi } from './api.ts';
export { MOCK_LOGIN } from './constants.ts';
export type { MockApiOptions, MockPluginOptions, ServeModuleOptions, User } from './types.ts';

export function isMockEnabled(): boolean {
  return process.env.PUBLIC_MOCK === '1' || process.env.PUBLIC_MOCK === 'true';
}

export function mockApi(options: MockPluginOptions = {}): Plugin {
  const enabled = options.enabled ?? isMockEnabled();
  const api = createMockApi(options);
  const handle = (req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void) => {
    void api.handle(req, res, next);
  };

  return {
    name: 'dashboard:mock-api',
    apply: () => enabled,
    configureServer(server) {
      server.middlewares.use(handle);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handle);
    }
  };
}

export function serveModule({ dir, base = MODULE_BASE }: ServeModuleOptions): Plugin {
  const root = resolve(dir);

  return {
    name: 'dashboard:serve-module',
    configurePreviewServer(server) {
      server.middlewares.use(base, (req, res, next) => {
        const pathname = decodeURIComponent(
          new URL(req.url ?? '/', 'http://local.invalid').pathname
        );
        const file = resolve(root, `.${pathname}`);
        if (!file.startsWith(root + sep)) return next();
        try {
          if (!statSync(file).isFile()) return next();
        } catch {
          return next();
        }
        res.setHeader('Content-Type', CONTENT_TYPES[extname(file)] ?? 'application/octet-stream');
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Cache-Control', 'no-cache');
        createReadStream(file).pipe(res);
      });
    }
  };
}
