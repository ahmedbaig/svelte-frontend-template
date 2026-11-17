# svelte-frontend-template

A starting point for the micro frontends of a home dashboard. Each module (TV, Car, Lab, Files and so on) runs on its own subdomain, such as `tv.dashboard.example`, and can also be mounted inside a shell app. Copy `apps/example` to start a new module.

It pairs with a Go backend template that serves REST, keeps sessions in Redis and pushes live events over SSE.

![Shell with the Posts module](docs/screenshots/shell.png)

## Stack

Svelte 5 (runes only), SvelteKit 3 with `adapter-static` in SPA mode, TypeScript strict, Vite 8, pnpm workspaces. SvelteKit 3 takes its config through `sveltekit({...})` in `vite.config.ts` (there is no `svelte.config.js`) and app code imports `#lib/...` through the `imports` field in each app's `package.json`. Live data uses SSE through `EventSource`. Tests use Vitest, Testing Library and Playwright.

## Layout

```
apps/shell
  src/lib/constants.ts       splash timing, dev scopes, pulse strengths, lab path
  src/lib/types.ts           ShellOptions, ModuleStatus
  src/lib/env.ts             PUBLIC_* settings
  src/lib/shell/             Shell state (session + manifest), manifest fetch, module loader
  src/lib/components/        Rail, ModuleHost, LoginScreen
  src/routes/                layout (splash, login, frame), home, [id]/[...path], lab
apps/example
  src/lib/constants.ts       module id, title, scopes, topics, API path, page size
  src/lib/posts/types.ts     Post, PostInput, PostsQuery, PostEvents, PostsApi
  src/lib/posts/             api.ts (client calls) → posts.svelte.ts (state) → *.svelte (view)
  src/module.ts              mount(target, ctx) for the shell
packages/sdk     src/ constants.ts, types.ts, client, errors, auth, refresh, session, sse, scopes; tests/
packages/ui      src/ constants.ts, types.ts, components/, motion/, tokens/, styles/; tests/
packages/mock    src/ constants.ts, types.ts, api (router), auth, events, http, features/ (posts); tests/
scripts/         new-module.sh
e2e/             Playwright specs, run against mock mode
docker/          nginx config used by the Dockerfile
```

## Code rules

- Every package and app keeps its type declarations in `types.ts` (one per feature folder when a feature has its own types). Other files hold functions, classes and components.
- Constants live in `constants.ts`: package wide in `packages/*/src`, app wide in `apps/*/src/lib`. No magic paths, header names, timings or keys inline.
- Tests sit outside the source in `tests/` next to `src/` in each package (Vitest) and in `e2e/` at the root (Playwright). Source folders hold no test files.
- Layering inside a feature: `api.ts` talks to the backend through the sdk client, `*.svelte.ts` holds state with runes, components only render state and call methods on it.
- Entry points stay thin: `module.ts` mounts one component, `+layout.svelte` wires the shell and the routes render one feature each.

## Commands

Node 24 and pnpm are required (`npm i -g pnpm`).

| Command        | What it does                                                           |
| -------------- | ---------------------------------------------------------------------- |
| `pnpm install` | Install all workspaces                                                 |
| `pnpm dev`     | Shell on :5173 and Posts on :5174, both in mock mode                   |
| `pnpm lint`    | Prettier check and ESLint                                              |
| `pnpm check`   | svelte-check and tsc, no errors or warnings allowed                    |
| `pnpm test`    | Unit and component tests                                               |
| `pnpm build`   | Builds every app, including the module build                           |
| `pnpm e2e`     | Playwright against `vite preview` in mock mode. Run `pnpm build` first |
| `pnpm format`  | Prettier write                                                         |

Run one app with `pnpm --filter @dashboard/example dev`. Add `PUBLIC_MOCK=1` to use the mock API.

## Micro frontend contract

Each module builds twice:

- `vite build` makes the standalone SPA in `dist/app`.
- `vite build --config vite.module.config.ts` makes `dist/module/module.js`, one ES module with its CSS injected.

`module.js` exports:

```ts
mount(target: HTMLElement, ctx: ModuleContext): { unmount(): void }
```

`ModuleContext` lives in `packages/sdk`:

```ts
{ apiBase: string; user: User; navigate(path: string): void; theme: 'light' | 'dark' }
```

The shell shows the splash, loads the session and the manifest, and keeps only the entries whose `scope` is in `user.features`. When a route like `/posts` opens, it calls `import(/* @vite-ignore */ url)`, mounts the module into a container and unmounts it on the next route change. The shell provides the global tokens and fonts, so `module.js` carries only component styles.

The manifest is a JSON list of `{ id, title, url, scope }`. The shell reads `PUBLIC_MANIFEST_URL`, which defaults to `/manifest.json`.

| File                                  | Points at                                    | Used by             |
| ------------------------------------- | -------------------------------------------- | ------------------- |
| `apps/shell/static/manifest.dev.json` | `http://localhost:5174/src/module.ts` (dev)  | `pnpm dev`          |
| `apps/shell/static/manifest.json`     | `http://localhost:4174/module/module.js`     | preview and e2e     |
| `apps/shell/manifest.example.json`    | `https://posts.dashboard.example/module/...` | copy for production |

In dev the shell imports the module source straight from the example's Vite server, which sends CORS headers for localhost. To test the real bundle, run `pnpm build`, then `PUBLIC_MOCK=1 pnpm --filter @dashboard/example preview` and `PUBLIC_MOCK=1 pnpm --filter @dashboard/shell preview`. The example preview serves `dist/module` at `/module/` with CORS.

In production, mount your own `manifest.json` into the shell container at `/usr/share/nginx/html/manifest.json`.

## Backend contract

- Base URL comes from `PUBLIC_API_BASE`. Empty means same origin. Requests send cookies.
- Every request sends `X-Request-ID` (a fresh UUID v7) and `X-Correlation-ID` (one per page load, or one per user action for writes). Both are read back from the response.
- Errors use one envelope and the matching HTTP status:

  ```json
  {
    "requestId": "...",
    "correlationId": "...",
    "errors": [
      {
        "code": "E422-1",
        "message": "Validation failed",
        "customerActions": ["..."],
        "supportActions": ["..."],
        "fields": [{ "field": "title", "rule": "min", "message": "..." }]
      }
    ]
  }
  ```

  The sdk throws `ApiError` with `status`, `code`, `message`, `fields`, `requestId` and `correlationId`. Network failures become `ApiError` with status 0.

- Lists return `{ items, total, take, skip }` and take `?take=&skip=`.
- Writes (`POST`, `PUT`, `PATCH`, `DELETE`) send `X-Dashboard-Request: 1`. The edge rejects writes without it (CSRF, together with `SameSite=Lax` cookies).
- Session: `GET /api/v1/session` returns `{ user, session }` or 401. `features` holds scopes such as `posts:read`.
- Password login (`mode: 'password'`, the dashboard edge): `POST /api/v1/auth/login` with `{ email, password }` returns `{ user, session, tokens: { accessExpiresIn, refreshExpiresIn } }` and sets httpOnly `access` and `refresh` cookies, so tokens never reach JavaScript. `POST /api/v1/auth/refresh` rotates both, `POST /api/v1/auth/logout` ends the session.
- Refresh: the sdk client calls `onUnauthorized` on a 401, the `LockedRefresher` refreshes once and the request is retried once. Refreshes run under the Web Lock `dashboard:auth-refresh`, and a tab that waited on the lock skips its own call when another tab already refreshed (timestamp in `localStorage`), so several tabs never spend the same refresh token. A timer refreshes one minute before the access token runs out.
- Dev login (`mode: 'dev'`, the Go backend template): `POST /api/v1/session/dev-login` works on localhost only and `DELETE /api/v1/session` signs out.
- Posts: `GET /api/v1/posts?take&skip&published&q`, `POST /api/v1/posts`, `GET|PATCH|DELETE /api/v1/posts/{id}`.
- SSE: `GET /api/v1/events?topics=posts,alerts`. Each event has `event: posts.created`, `id: <stream id>` and a JSON `data` envelope `{ topic, type, id, data, correlationId, at }`. The server sends `: ping` every 15 seconds and the browser resends `Last-Event-ID` on reconnect.

`EventStream` in the sdk subscribes by topic with typed handlers, exposes `status` (`connecting`, `open`, `closed`) as a rune, backs off when the connection closes, and stops for good on `close()`.

## Mock mode

Set `PUBLIC_MOCK=1` and the `mockApi()` Vite plugin answers `/api/*` in dev and preview. No backend is needed.

- Twelve seeded posts, kept in memory per server.
- Password login like the edge: `demo@dashboard.local` / `paper-glass-demo` (in `packages/mock/src/constants.ts`), `access` and `refresh` cookies, rotation, reuse of an old refresh token returns 401. Dev login works too. Writes without `X-Dashboard-Request` get 403, as on the edge.
- Scopes are enforced: 401 without a session, 403 without the scope.
- Validation follows the backend: a title under 3 characters returns 422 with field errors.
- `/api/v1/events` streams `posts.created`, `posts.updated` and `posts.deleted`, pings every 15 seconds and replays from `Last-Event-ID`.

Open two tabs on the same app, create a post in one and it appears in the other.

## Add a module

```sh
sh scripts/new-module.sh tv 5175
pnpm install
pnpm --filter @dashboard/tv dev
```

The script copies `apps/example` to `apps/tv`, renames the package, module id, title and ports, and prints the manifest entry to add. Then replace `src/lib/posts` with the real feature and set the scopes and topics in `src/lib/constants.ts`. Keep `src/module.ts` as it is.

## Design rules

The look is paper glass. Tokens live in `packages/ui/src/tokens`.

- Light theme on warm paper `#F2F1EE`, raised surfaces `#FAF9F7`, ink `#101014`.
- One blue accent: `#2D81FF` for fills and live, `#1659C4` for text. Danger is `#B3261E`. No orange anywhere.
- Colour means something needs a look. Healthy is ink.
- Square corners everywhere. Status dots are the only circles.
- Frosted glass panels (`blur(28px) saturate(180%)`) sit over soft blue and ink colour fields with faint scanlines. Never glass on glass.
- Archivo for display, one Instrument Serif italic word per headline, Inter for body, Geist Mono for numbers and 10 px uppercase labels such as `01 — Posts`.
- Fonts are self-hosted through `@fontsource`, so the app works on a LAN without a CDN.
- Everything reads CSS variables, so a dark theme can be added later by overriding them.

Components: `Panel`, `Eyebrow`, `Button`, `Input`, `Textarea`, `Toggle`, `Stat`, `Table`, `Badge`, `StatusDot`, `Toast` with `Toaster` and `ToastStore`, `Drawer`, `EmptyState`, `Splash`, `LoginForm`, `DevLogin` and `ParticleField`.

## Motion

Particle waves live once in `packages/ui/src/motion` and every app uses them:

| Piece           | Where                                            | What                                                                                                                                                |
| --------------- | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ParticleField` | login background, behind the frame, `/lab`       | WebGL2 point field on a wave, square particles in ink with a few accent ones. `pulse()` pushes it outwards, clicks send ripples that bend the field |
| `dissolve`      | route changes, login card, `transition:dissolve` | Svelte transition: the container fades through an SVG turbulence displacement while a Canvas2D burst of particles leaves or gathers around it       |
| `liquid`        | `ModuleHost`, `use:liquid={{ key }}`             | Action: a short distortion and particle pulse when the element resizes past 24 px or `key` changes                                                  |

- Raw WebGL2, no library: the field is one shader program and one buffer, so a dependency like ogl or three would only add weight. The dissolve uses Canvas2D so a transition never spends a second WebGL context.
- Guards: `prefers-reduced-motion` gives one still frame and plain fades, the loop stops when the tab is hidden or the canvas is off screen, device pixel ratio is capped at 1.5, particles are capped at 9000 and the density halves when the average frame passes 24 ms. Without WebGL the field reports `supported = false` and draws nothing.
- Colours come from `--ink` and `--accent`, so the field follows the tokens.

Open `/lab` in the shell (no login needed) to try all three.

## Docker

One image per app, picked with `APP`:

```sh
docker build --build-arg APP=example -t dashboard-posts .
docker build --build-arg APP=shell -t dashboard-shell .
docker run -p 8080:8080 dashboard-posts
```

nginx serves the SPA with a fallback to `index.html`, caches `/_app/immutable/` for a year, sends `no-cache` for everything else, and serves `/module/module.js` with CORS so the shell can load it from another subdomain. The container runs as UID 101 and has a health check on `/healthz`.

## License

MIT
