import type { Page, PageInfo } from './types';

export function pageInfo({
  total,
  take,
  skip
}: Pick<Page<unknown>, 'total' | 'take' | 'skip'>): PageInfo {
  return {
    from: total === 0 ? 0 : skip + 1,
    to: Math.min(skip + take, total),
    hasPrev: skip > 0,
    hasNext: skip + take < total
  };
}
