import { EVENT_SESSION_CHANGED, EVENT_SESSION_REVOKED } from './constants';
import { EventStream } from './sse.svelte';
import type { EventStreamOptions, SessionEvent, SessionWatcherFactory } from './types';

export function asSessionEvent(value: unknown): SessionEvent | null {
  if (typeof value !== 'object' || value === null) return null;
  const event = value as Partial<SessionEvent> & { data?: unknown };
  if (typeof event.sid === 'string') return event as SessionEvent;
  return event.data === undefined ? null : asSessionEvent(event.data);
}

export function sessionWatcher(
  options: Omit<EventStreamOptions, 'topics'> & { topics?: string[] } = {}
): SessionWatcherFactory {
  return ({ revoked, changed }) => {
    const stream = new EventStream({ ...options, topics: options.topics ?? ['session'] });
    stream.on(EVENT_SESSION_REVOKED, (raw) => {
      const event = asSessionEvent(raw);
      if (event) revoked(event);
    });
    stream.on(EVENT_SESSION_CHANGED, (raw) => {
      const event = asSessionEvent(raw);
      if (event) changed(event);
    });
    return { close: () => stream.close() };
  };
}
