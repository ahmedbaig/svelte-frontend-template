import type { AuthMode } from '@dashboard/sdk';

export type ModuleStatus = 'loading' | 'mounted' | 'error';

export interface ShellOptions {
  apiBase: string;
  manifestUrl: string;
  authMode: AuthMode;
}
