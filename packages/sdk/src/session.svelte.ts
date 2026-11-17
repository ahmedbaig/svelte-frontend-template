import { authApi, type AuthApi } from './auth';
import { ApiError } from './errors';
import { LockedRefresher } from './refresh';
import { hasScope } from './scopes';
import type {
  ApiClient,
  AuthMode,
  DevLoginInput,
  LoginInput,
  LoginResponse,
  Refresher,
  SessionInfo,
  SessionOptions,
  SessionStatus,
  SessionWatcher,
  SessionWatcherFactory,
  User
} from './types';

export class Session {
  user = $state<User | null>(null);
  info = $state<SessionInfo | null>(null);
  status = $state<SessionStatus>('loading');
  error = $state<ApiError | null>(null);
  readonly mode: AuthMode;
  readonly #api: AuthApi;
  readonly #refresher: Refresher | null;
  readonly #watch: SessionWatcherFactory | null;
  #watcher: SessionWatcher | null = null;
  revokedReason = $state<string | null>(null);

  constructor(client: ApiClient, options: SessionOptions = {}) {
    this.mode = options.mode ?? 'password';
    this.#api = authApi(client);
    this.#refresher =
      this.mode === 'password'
        ? (options.refresher ??
          new LockedRefresher(this.#api, {
            onRefreshed: (response) => {
              this.user = response.user;
            },
            onExpired: () => this.#signOut()
          }))
        : null;
    if (this.#refresher) client.onUnauthorized(() => this.#refresher!.refresh());
    this.#watch = options.watch ?? null;
  }

  can(scope: string): boolean {
    return hasScope(this.user, scope);
  }

  async load(): Promise<void> {
    this.status = 'loading';
    try {
      const response = await this.#api.session();
      this.#signIn(response.user, response.session ?? null);
    } catch (error) {
      this.#fail(error, true);
    }
  }

  login(input: LoginInput): Promise<void> {
    return this.loginWith(() => this.#api.login(input));
  }

  async loginWith(run: () => Promise<LoginResponse>): Promise<void> {
    let response: LoginResponse;
    try {
      response = await run();
    } catch (error) {
      if (error instanceof ApiError) return this.#fail(error);
      throw error;
    }
    this.#signIn(response.user, response.session);
    this.#refresher?.schedule(response.tokens.accessExpiresIn);
  }

  async devLogin(input: DevLoginInput): Promise<void> {
    try {
      const response = await this.#api.devLogin(input);
      this.#signIn(response.user, response.session ?? null);
    } catch (error) {
      this.#fail(error);
    }
  }

  async logout(): Promise<void> {
    this.#refresher?.stop();
    try {
      await (this.mode === 'dev' ? this.#api.devLogout() : this.#api.logout());
    } finally {
      this.#signOut();
    }
  }

  async reload(): Promise<void> {
    try {
      const response = await this.#api.session();
      this.user = response.user;
      this.info = response.session ?? this.info;
    } catch (error) {
      this.#fail(error, true);
    }
  }

  #signIn(user: User, info: SessionInfo | null): void {
    this.user = user;
    this.info = info;
    this.error = null;
    this.revokedReason = null;
    this.status = 'signed-in';
    this.#watcher?.close();
    this.#watcher =
      this.#watch?.({
        revoked: (event) => {
          this.#refresher?.stop();
          this.#signOut();
          this.revokedReason = event.reason ?? 'signed out';
        },
        changed: () => void this.reload()
      }) ?? null;
  }

  #signOut(): void {
    this.#watcher?.close();
    this.#watcher = null;
    this.user = null;
    this.info = null;
    this.status = 'signed-out';
  }

  #fail(error: unknown, quiet401 = false): void {
    if (!(error instanceof ApiError)) throw error;
    this.#signOut();
    if (error.status === 401) {
      this.error = quiet401 ? null : error;
      return;
    }
    this.error = error;
    this.status = 'error';
  }
}
