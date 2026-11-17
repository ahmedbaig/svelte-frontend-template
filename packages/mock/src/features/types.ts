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

export interface ListQuery {
  take: number;
  skip: number;
  published?: boolean;
  q?: string;
}
