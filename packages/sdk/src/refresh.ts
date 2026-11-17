import type { AuthApi } from './auth';
import {
  REFRESHED_AT_KEY,
  REFRESH_EARLY_MS,
  REFRESH_LOCK,
  REFRESH_MIN_DELAY_MS
} from './constants';
import { ApiError } from './errors';
import type { LockManagerLike, Refresher, RefresherOptions, StorageLike } from './types';

function defaultLocks(): LockManagerLike | null {
  return typeof navigator !== 'undefined' && navigator.locks ? navigator.locks : null;
}

function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export class LockedRefresher implements Refresher {
  readonly #api: AuthApi;
  readonly #locks: LockManagerLike | null;
  readonly #storage: StorageLike | null;
  readonly #now: () => number;
  readonly #onRefreshed: RefresherOptions['onRefreshed'];
  readonly #onExpired: RefresherOptions['onExpired'];
  #inflight: Promise<boolean> | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(api: AuthApi, options: RefresherOptions = {}) {
    this.#api = api;
    this.#locks = options.locks === undefined ? defaultLocks() : options.locks;
    this.#storage = options.storage === undefined ? defaultStorage() : options.storage;
    this.#now = options.now ?? Date.now;
    this.#onRefreshed = options.onRefreshed;
    this.#onExpired = options.onExpired;
  }

  refresh(): Promise<boolean> {
    this.#inflight ??= this.#run().finally(() => {
      this.#inflight = null;
    });
    return this.#inflight;
  }

  schedule(expiresInSeconds: number | string): void {
    clearTimeout(this.#timer);
    const seconds = Number(expiresInSeconds) || 0;
    const delay = Math.max(seconds * 1000 - REFRESH_EARLY_MS, REFRESH_MIN_DELAY_MS);
    this.#timer = setTimeout(() => void this.refresh(), delay);
  }

  stop(): void {
    clearTimeout(this.#timer);
    this.#timer = undefined;
  }

  async #run(): Promise<boolean> {
    const waitedFrom = this.#now();
    const work = () => this.#refreshUnlessDone(waitedFrom);
    return this.#locks ? this.#locks.request(REFRESH_LOCK, work) : work();
  }

  async #refreshUnlessDone(waitedFrom: number): Promise<boolean> {
    if (this.#lastRefreshedAt() > waitedFrom) return true;
    try {
      const response = await this.#api.refresh();
      this.#storage?.setItem(REFRESHED_AT_KEY, String(this.#now()));
      this.schedule(response.tokens.accessExpiresIn);
      this.#onRefreshed?.(response);
      return true;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        this.stop();
        this.#onExpired?.();
        return false;
      }
      throw error;
    }
  }

  #lastRefreshedAt(): number {
    return Number(this.#storage?.getItem(REFRESHED_AT_KEY) ?? 0) || 0;
  }
}
