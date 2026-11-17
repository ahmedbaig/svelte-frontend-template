import {
  Session,
  createApiClient,
  filterByScope,
  sessionWatcher,
  type ManifestEntry
} from '@dashboard/sdk';
import { getContext, setContext } from 'svelte';
import type { ShellOptions } from '../types.ts';
import { fetchManifest } from './manifest.ts';

const KEY = Symbol('shell');

export class Shell {
  readonly session: Session;
  readonly options: ShellOptions;
  manifest = $state<ManifestEntry[]>([]);
  manifestError = $state<string | null>(null);

  constructor(options: ShellOptions) {
    this.options = options;
    this.session = new Session(createApiClient({ baseUrl: options.apiBase }), {
      mode: options.authMode,
      watch: options.authMode === 'password' ? sessionWatcher({ baseUrl: options.apiBase }) : null
    });
  }

  async start(): Promise<void> {
    await Promise.all([this.session.load(), this.loadManifest()]);
  }

  async loadManifest(): Promise<void> {
    try {
      this.manifest = await fetchManifest(this.options.manifestUrl);
      this.manifestError = null;
    } catch (error) {
      if (!(error instanceof Error)) throw error;
      this.manifestError = error.message;
    }
  }

  get modules(): ManifestEntry[] {
    return filterByScope(this.manifest, this.session.user);
  }

  find(id: string): ManifestEntry | undefined {
    return this.modules.find((entry) => entry.id === id);
  }
}

export function provideShell(shell: Shell): Shell {
  return setContext(KEY, shell);
}

export function useShell(): Shell {
  return getContext<Shell>(KEY);
}
