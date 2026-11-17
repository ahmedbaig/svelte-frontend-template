export interface User {
  id: string;
  email: string;
  name: string;
  roles: string[];
  features: string[];
}

export interface SessionInfo {
  sid: string;
  device: string;
  browser: string;
  ip: string;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
}

export interface SessionResponse {
  user: User;
  session?: SessionInfo;
}

export interface DevLoginInput {
  email: string;
  name: string;
  roles: string[];
  features: string[];
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface TokenExpiry {
  accessExpiresIn: number | string;
  refreshExpiresIn: number | string;
}

export interface LoginResponse {
  user: User;
  session: SessionInfo;
  tokens: TokenExpiry;
}

export interface RefreshResponse {
  user: User;
  tokens: TokenExpiry;
}

export type AuthMode = 'password' | 'dev';

export type SessionStatus = 'loading' | 'signed-in' | 'signed-out' | 'error';

export interface SessionOptions {
  mode?: AuthMode;
  refresher?: Refresher;
  watch?: SessionWatcherFactory | null;
}

export interface SessionEvent {
  type: string;
  sid: string;
  reason?: string;
}

export interface SessionWatcher {
  close(): void;
}

export type SessionWatcherFactory = (handlers: {
  revoked: (event: SessionEvent) => void;
  changed: (event: SessionEvent) => void;
}) => SessionWatcher;

export interface Refresher {
  refresh(): Promise<boolean>;
  schedule(expiresInSeconds: number | string): void;
  stop(): void;
}

export interface LockManagerLike {
  request<T>(name: string, callback: () => Promise<T>): Promise<T>;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface RefresherOptions {
  locks?: LockManagerLike | null;
  storage?: StorageLike | null;
  now?: () => number;
  onRefreshed?: (response: RefreshResponse) => void;
  onExpired?: () => void;
}

export interface Page<T> {
  items: T[];
  total: number;
  take: number;
  skip: number;
}

export interface PageInfo {
  from: number;
  to: number;
  hasPrev: boolean;
  hasNext: boolean;
}

export type Query = Record<string, string | number | boolean | null | undefined>;

export interface RequestOptions {
  query?: Query;
  body?: unknown;
  correlationId?: string;
  signal?: AbortSignal;
  retry?: boolean;
}

export interface FieldError {
  field: string;
  rule: string;
  message: string;
}

export interface ErrorItem {
  code: string;
  message: string;
  customerActions?: string[];
  supportActions?: string[];
  fields?: FieldError[];
}

export interface ErrorEnvelope {
  requestId: string;
  correlationId: string;
  errors: ErrorItem[];
}

export interface RequestIds {
  requestId: string;
  correlationId: string;
}

export interface ApiResponse<T> extends RequestIds {
  status: number;
  data: T;
}

export interface ApiClientOptions {
  baseUrl?: string;
  fetch?: typeof fetch;
  correlationId?: string;
  requestId?: () => string;
  onUnauthorized?: () => Promise<boolean>;
}

export interface ApiClient {
  readonly baseUrl: string;
  send<T>(method: string, path: string, options?: RequestOptions): Promise<ApiResponse<T>>;
  get<T>(path: string, options?: RequestOptions): Promise<T>;
  post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T>;
  put<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T>;
  patch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T>;
  delete<T = void>(path: string, options?: RequestOptions): Promise<T>;
  onUnauthorized(handler: (() => Promise<boolean>) | null): void;
}

export type Theme = 'light' | 'dark';

export interface ModuleContext {
  apiBase: string;
  user: User;
  navigate(path: string): void;
  theme: Theme;
}

export interface ModuleHandle {
  unmount(): void;
}

export interface MicroFrontend {
  mount(target: HTMLElement, ctx: ModuleContext): ModuleHandle;
}

export interface ManifestEntry {
  id: string;
  title: string;
  url: string;
  scope: string;
}

export type StreamStatus = 'connecting' | 'open' | 'closed';

export interface SseEnvelope<T = unknown> {
  topic: string;
  type: string;
  id: string;
  data: T;
  correlationId: string;
  at: string;
}

export type EventHandler<T> = (event: SseEnvelope<T>) => void;

export interface EventSourceLike {
  readonly readyState: number;
  onopen: ((event: Event) => void) | null;
  onerror: ((event: Event) => void) | null;
  addEventListener(type: string, listener: (event: MessageEvent<string>) => void): void;
  close(): void;
}

export type EventSourceFactory = (url: string, init: EventSourceInit) => EventSourceLike;

export interface BackoffOptions {
  initialMs: number;
  maxMs: number;
}

export interface EventStreamOptions {
  baseUrl?: string;
  topics: string[];
  withCredentials?: boolean;
  backoff?: BackoffOptions;
  createEventSource?: EventSourceFactory;
}
