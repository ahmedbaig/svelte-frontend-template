export const moduleInfo = {
  id: 'posts',
  title: 'Posts',
  index: 1,
  readScope: 'posts:read',
  writeScope: 'posts:write',
  topics: ['posts']
} as const;

export const devScopes = [moduleInfo.readScope, moduleInfo.writeScope];

export const POSTS_PATH = '/api/v1/posts';
export const PAGE_SIZE = 10;
