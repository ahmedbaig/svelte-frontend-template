import { TOAST_ERROR_TIMEOUT_MS, TOAST_TIMEOUT_MS } from './constants';
import type { ErrorLike, ToastInput, ToastItem } from './types';

export class ToastStore {
  items = $state<ToastItem[]>([]);
  #next = 1;
  #timers = new Map<number, ReturnType<typeof setTimeout>>();

  push(input: ToastInput): number {
    const id = this.#next++;
    const item: ToastItem = { tone: 'info', timeoutMs: TOAST_TIMEOUT_MS, ...input, id };
    this.items = [...this.items, item];
    if (item.timeoutMs > 0) {
      this.#timers.set(
        id,
        setTimeout(() => this.dismiss(id), item.timeoutMs)
      );
    }
    return id;
  }

  error(error: ErrorLike, title = 'Something went wrong'): number {
    return this.push({
      tone: 'error',
      title,
      message: error.message,
      meta: error.requestId ? `Request ${error.requestId}` : undefined,
      timeoutMs: TOAST_ERROR_TIMEOUT_MS
    });
  }

  success(title: string, message?: string): number {
    return this.push({ tone: 'success', title, message });
  }

  dismiss(id: number): void {
    clearTimeout(this.#timers.get(id));
    this.#timers.delete(id);
    this.items = this.items.filter((item) => item.id !== id);
  }

  clear(): void {
    for (const id of this.#timers.keys()) this.dismiss(id);
    this.items = [];
  }
}

export function createToaster(): ToastStore {
  return new ToastStore();
}
