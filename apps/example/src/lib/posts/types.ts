import type { postsApi } from './api';

export interface Post {
  id: string;
  authorId: string;
  title: string;
  body: string;
  views: number;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PostInput {
  title: string;
  body: string;
  published: boolean;
}

export type PostsQuery = {
  take: number;
  skip: number;
  q?: string;
  published?: boolean;
};

export type PostEvents = {
  'posts.created': Post;
  'posts.updated': Post;
  'posts.deleted': { id: string };
};

export type FieldErrors = Record<string, string>;

export type PostsApi = ReturnType<typeof postsApi>;
