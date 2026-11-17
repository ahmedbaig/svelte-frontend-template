import { newCorrelationId, type ApiClient, type Page } from '@dashboard/sdk';
import { POSTS_PATH } from '../constants';
import type { Post, PostInput, PostsQuery } from './types';

const path = (id?: string) => (id ? `${POSTS_PATH}/${encodeURIComponent(id)}` : POSTS_PATH);

export function postsApi(client: ApiClient) {
  return {
    list: (query: PostsQuery, signal?: AbortSignal) =>
      client.get<Page<Post>>(path(), { query, signal }),
    get: (id: string) => client.get<Post>(path(id)),
    create: (input: PostInput) =>
      client.post<Post>(path(), input, { correlationId: newCorrelationId() }),
    update: (id: string, patch: Partial<PostInput>) =>
      client.patch<Post>(path(id), patch, { correlationId: newCorrelationId() }),
    remove: (id: string) => client.delete(path(id), { correlationId: newCorrelationId() })
  };
}
