import { isManifest, type ManifestEntry } from '@dashboard/sdk';

export async function fetchManifest(url: string): Promise<ManifestEntry[]> {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Manifest request failed with ${response.status}`);
  const body: unknown = await response.json();
  if (!isManifest(body)) throw new Error('Manifest must be a list of {id, title, url, scope}');
  return body;
}
