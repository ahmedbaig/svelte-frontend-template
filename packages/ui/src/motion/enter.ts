import { cubicOut } from 'svelte/easing';
import type { TransitionConfig } from 'svelte/transition';
import { ENTER_DURATION_MS, ENTER_OFFSET_PX } from '../constants';
import type { EnterParams } from '../types';
import { prefersReducedMotion } from './palette';

export function enter(_node: Element, params: EnterParams = {}): TransitionConfig {
  const duration = params.duration ?? ENTER_DURATION_MS;
  const delay = params.delay ?? 0;
  if (prefersReducedMotion()) {
    return { delay, duration: Math.min(duration, 160), css: (t) => `opacity: ${t}` };
  }
  const x = params.x ?? 0;
  const y = params.y ?? ENTER_OFFSET_PX;
  return {
    delay,
    duration,
    easing: cubicOut,
    css: (t, u) => `opacity: ${t}; transform: translate(${u * x}px, ${u * y}px)`
  };
}
