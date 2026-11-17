import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AuthStore } from './auth.ts';
import type { EventHub } from './events.ts';

export interface User {
  id: string;
  email: string;
  name: string;
  roles: string[];
  features: string[];
}

export interface MockApiOptions {
  pingMs?: number;
  accessTtlS?: number;
  now?: () => number;
}

export interface MockPluginOptions extends MockApiOptions {
  enabled?: boolean;
}

export interface ServeModuleOptions {
  dir: string;
  base?: string;
}

export type Next = (error?: unknown) => void;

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

export interface RequestContext {
  requestId: string;
  correlationId: string;
}

export interface MockSession {
  sid: string;
  user: User;
  device: string;
  browser: string;
  ip: string;
  createdAt: string;
  lastSeenAt: string;
  accessToken: string;
  accessExpiresAt: number;
  refreshToken: string;
}

export interface MockPastSession {
  device: string;
  browser: string;
  ip: string;
  createdAt: string;
  endedAt: string;
  reason: string;
}

export interface MockAccount {
  user: User;
  password: string;
  disabled: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface StoredEvent {
  streamId: string;
  topic: string;
  type: string;
  payload: string;
}

export interface EventClient {
  res: ServerResponse;
  topics: Set<string>;
}

export interface EventHubOptions {
  pingMs?: number;
  historySize?: number;
}

export interface MockCall {
  req: IncomingMessage;
  res: ServerResponse;
  url: URL;
  method: string;
  path: string;
  ctx: RequestContext;
  hub: EventHub;
  auth: AuthStore;
  caller(): MockSession;
  requireScope(scope: string): User;
  requireRole(role: string): MockSession;
}

export type MockFeature = (call: MockCall) => Promise<boolean> | boolean;
