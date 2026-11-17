import type { AuthMode } from '@dashboard/sdk';

export const SPLASH_MIN_MS = 600;
export const DEFAULT_MANIFEST_URL = '/manifest.json';
export const DEFAULT_AUTH_MODE: AuthMode = 'dev';
export const DEV_SCOPES = ['posts:read', 'posts:write', 'tv:watch'];
export const DEV_SELECTED_SCOPES = ['posts:read', 'posts:write'];
export const LOGIN_PULSE = 1.4;
export const ROUTE_PULSE = 0.8;
export const LAB_PATH = '/lab';
