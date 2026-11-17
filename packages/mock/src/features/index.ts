import type { MockFeature } from '../types.ts';
import { postsFeature } from './posts.ts';

export function createFeatures(): MockFeature[] {
  return [postsFeature()];
}
