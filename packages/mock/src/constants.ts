export const COOKIE_ACCESS = 'access';
export const COOKIE_REFRESH = 'refresh';
export const CSRF_HEADER = 'x-dashboard-request';

export const PATH_SESSION = '/api/v1/session';
export const PATH_DEV_LOGIN = '/api/v1/session/dev-login';
export const PATH_AUTH = '/api/v1/auth';
export const PATH_LOGIN = '/api/v1/auth/login';
export const PATH_REFRESH = '/api/v1/auth/refresh';
export const PATH_LOGOUT = '/api/v1/auth/logout';
export const PATH_EVENTS = '/api/v1/events';
export const PATH_POSTS = '/api/v1/posts';
export const PATH_SESSIONS = '/api/v1/auth/sessions';
export const PATH_REVOKE_OTHERS = '/api/v1/auth/sessions/revoke-others';
export const PATH_PASSWORD = '/api/v1/auth/password';

export const EVENT_SESSION_REVOKED = 'session.revoked';
export const EVENT_SESSION_CHANGED = 'session.changed';
export const HISTORY_SIZE = 20;
export const MIN_PASSWORD_LENGTH = 12;

export const ACCESS_TTL_S = 600;
export const REFRESH_TTL_S = 604_800;

export const MOCK_LOGIN = {
  email: 'demo@dashboard.local',
  password: 'paper-glass-demo',
  name: 'Demo User',
  roles: ['admin'],
  features: ['*']
};

export const DEFAULT_PING_MS = 15_000;
export const EVENT_HISTORY_SIZE = 200;
export const SSE_RETRY_MS = 2000;

export const MODULE_BASE = '/module';
export const CONTENT_TYPES: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.map': 'application/json; charset=utf-8'
};
