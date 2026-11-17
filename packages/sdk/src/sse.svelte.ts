import { buildUrl } from './client';
import { DEFAULT_BACKOFF, EVENTS_PATH, EVENT_SOURCE_CLOSED } from './constants';
import type {
  BackoffOptions,
  EventHandler,
  EventSourceFactory,
  EventSourceLike,
  EventStreamOptions,
  SseEnvelope,
  StreamStatus
} from './types';

export function backoffDelay(attempt: number, { initialMs, maxMs }: BackoffOptions): number {
  return Math.min(maxMs, initialMs * 2 ** attempt);
}

export class EventStream<Events extends Record<string, unknown> = Record<string, unknown>> {
  status = $state<StreamStatus>('connecting');
  lastEventId = $state<string | null>(null);
  attempt = $state(0);

  readonly url: string;
  readonly #handlers = new Map<string, Set<EventHandler<never>>>();
  readonly #listeners = new Map<string, (event: MessageEvent<string>) => void>();
  readonly #create: EventSourceFactory;
  readonly #withCredentials: boolean;
  readonly #backoff: BackoffOptions;
  #source: EventSourceLike | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;
  #stopped = false;

  constructor(options: EventStreamOptions) {
    this.url = buildUrl(options.baseUrl ?? '', EVENTS_PATH, { topics: options.topics.join(',') });
    this.#create = options.createEventSource ?? ((url, init) => new EventSource(url, init));
    this.#withCredentials = options.withCredentials ?? true;
    this.#backoff = options.backoff ?? DEFAULT_BACKOFF;
    this.#connect();
  }

  on<K extends keyof Events & string>(type: K, handler: EventHandler<Events[K]>): () => void {
    let handlers = this.#handlers.get(type);
    if (!handlers) {
      handlers = new Set();
      this.#handlers.set(type, handlers);
      this.#listen(type);
    }
    handlers.add(handler);
    return () => handlers.delete(handler);
  }

  close(): void {
    this.#stopped = true;
    clearTimeout(this.#timer);
    this.#source?.close();
    this.#source = null;
    this.status = 'closed';
  }

  #listen(type: string): void {
    const listener = (event: MessageEvent<string>) => this.#dispatch(type, event);
    this.#listeners.set(type, listener);
    this.#source?.addEventListener(type, listener);
  }

  #dispatch(type: string, event: MessageEvent<string>): void {
    if (event.lastEventId) this.lastEventId = event.lastEventId;
    let envelope: SseEnvelope<never>;
    try {
      envelope = JSON.parse(event.data);
    } catch {
      return;
    }
    for (const handler of this.#handlers.get(type) ?? []) handler(envelope);
  }

  #connect(): void {
    if (this.#stopped) return;
    this.status = 'connecting';
    const source = this.#create(this.url, { withCredentials: this.#withCredentials });
    this.#source = source;
    for (const [type, listener] of this.#listeners) source.addEventListener(type, listener);
    source.onopen = () => {
      this.attempt = 0;
      this.status = 'open';
    };
    source.onerror = () => {
      if (this.#stopped || source !== this.#source) return;
      if (source.readyState === EVENT_SOURCE_CLOSED) {
        source.close();
        this.#retry();
        return;
      }
      this.status = 'connecting';
    };
  }

  #retry(): void {
    this.status = 'closed';
    const delay = backoffDelay(this.attempt, this.#backoff);
    this.attempt += 1;
    this.#timer = setTimeout(() => this.#connect(), delay);
  }
}
