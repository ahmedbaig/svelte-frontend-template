import type { ManifestEntry, MicroFrontend } from './types';

export function isMicroFrontend(value: unknown): value is MicroFrontend {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { mount?: unknown }).mount === 'function'
  );
}

export function isManifest(value: unknown): value is ManifestEntry[] {
  return (
    Array.isArray(value) &&
    value.every(
      (entry) =>
        typeof entry === 'object' &&
        entry !== null &&
        ['id', 'title', 'url', 'scope'].every(
          (key) => typeof (entry as Record<string, unknown>)[key] === 'string'
        )
    )
  );
}
