export const REQUEST_ID_HEADER = 'X-Request-ID';
export const CORRELATION_ID_HEADER = 'X-Correlation-ID';
export const CSRF_HEADER = 'X-Dashboard-Request';
export const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

export const NETWORK_ERROR_CODE = 'E0-network';

export const SESSION_PATH = '/api/v1/session';
export const DEV_LOGIN_PATH = '/api/v1/session/dev-login';
export const LOGIN_PATH = '/api/v1/auth/login';
export const REFRESH_PATH = '/api/v1/auth/refresh';
export const LOGOUT_PATH = '/api/v1/auth/logout';
export const EVENTS_PATH = '/api/v1/events';
export const AUTH_PATHS = ['/api/v1/auth/login', '/api/v1/auth/refresh', '/api/v1/auth/logout'];
export const EVENT_SESSION_REVOKED = 'session.revoked';
export const EVENT_SESSION_CHANGED = 'session.changed';

export const DEV_LOGIN_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

export const REFRESH_LOCK = 'dashboard:auth-refresh';
export const REFRESHED_AT_KEY = 'dashboard:auth-refreshed-at';
export const REFRESH_EARLY_MS = 60_000;
export const REFRESH_MIN_DELAY_MS = 5_000;

export const EVENT_SOURCE_CLOSED = 2;
export const DEFAULT_BACKOFF = { initialMs: 1000, maxMs: 30000 };
