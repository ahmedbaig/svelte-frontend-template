import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { WRITE, devLogin, startMock } from './helpers.ts';

let base = '';
let stop: () => Promise<void>;

beforeAll(async () => {
  ({ base, stop } = await startMock());
});

afterAll(() => stop());

describe('posts feature', () => {
  it('paginates posts for a signed in reader', async () => {
    const cookie = await devLogin(base, ['posts:read']);
    const res = await fetch(`${base}/api/v1/posts?take=5&skip=5`, { headers: { cookie } });
    const page = (await res.json()) as { items: unknown[] };

    expect(res.status).toBe(200);
    expect(page).toMatchObject({ take: 5, skip: 5, total: 12 });
    expect(page.items).toHaveLength(5);
  });

  it('rejects short titles with field errors', async () => {
    const cookie = await devLogin(base, ['posts:read', 'posts:write']);
    const res = await fetch(`${base}/api/v1/posts`, {
      method: 'POST',
      headers: { ...WRITE, cookie },
      body: JSON.stringify({ title: 'ab', body: '', published: false })
    });
    const body = (await res.json()) as { errors: unknown[] };

    expect(res.status).toBe(422);
    expect(body.errors[0]).toMatchObject({
      code: 'E422-1',
      fields: [{ field: 'title', rule: 'min' }]
    });
  });

  it('forbids writes without posts:write', async () => {
    const cookie = await devLogin(base, ['posts:read']);
    const res = await fetch(`${base}/api/v1/posts`, {
      method: 'POST',
      headers: { ...WRITE, cookie },
      body: JSON.stringify({ title: 'Hello there' })
    });

    expect(res.status).toBe(403);
  });
});
