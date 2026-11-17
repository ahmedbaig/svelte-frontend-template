import {
  DEV_LOGIN_HOSTS,
  DEV_LOGIN_PATH,
  LOGIN_PATH,
  LOGOUT_PATH,
  REFRESH_PATH,
  SESSION_PATH
} from './constants';
import type {
  ApiClient,
  DevLoginInput,
  LoginInput,
  LoginResponse,
  RefreshResponse,
  SessionResponse
} from './types';

export function authApi(client: ApiClient) {
  return {
    session: () => client.get<SessionResponse>(SESSION_PATH),
    login: (input: LoginInput) => client.post<LoginResponse>(LOGIN_PATH, input),
    refresh: () => client.post<RefreshResponse>(REFRESH_PATH, {}, { retry: false }),
    logout: () => client.post<void>(LOGOUT_PATH, {}, { retry: false }),
    devLogin: (input: DevLoginInput) => client.post<SessionResponse>(DEV_LOGIN_PATH, input),
    devLogout: () => client.delete(SESSION_PATH)
  };
}

export type AuthApi = ReturnType<typeof authApi>;

export function canDevLogin(hostname: string): boolean {
  return DEV_LOGIN_HOSTS.includes(hostname);
}
