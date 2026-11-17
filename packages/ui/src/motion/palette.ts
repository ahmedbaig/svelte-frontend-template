import { FALLBACK_ACCENT, FALLBACK_INK, REDUCED_MOTION_QUERY } from '../constants';
import type { FieldPalette, Rgb } from '../types';

export function parseColor(value: string, fallback: string = FALLBACK_INK): Rgb {
  const text = value.trim() || fallback;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (hex?.[1]) {
    const digits =
      hex[1].length === 3
        ? hex[1]
            .split('')
            .map((d) => d + d)
            .join('')
        : hex[1];
    return [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16) / 255) as Rgb;
  }
  const rgb = /^rgba?\(([^)]+)\)$/i.exec(text);
  if (rgb?.[1]) {
    const parts = rgb[1]
      .split(/[\s,/]+/)
      .filter(Boolean)
      .slice(0, 3)
      .map(Number);
    if (parts.length === 3 && parts.every(Number.isFinite)) {
      return parts.map((p) => p / 255) as Rgb;
    }
  }
  return text === fallback ? [0, 0, 0] : parseColor(fallback, fallback);
}

export function readPalette(element: Element): FieldPalette {
  const style = getComputedStyle(element);
  return {
    ink: parseColor(style.getPropertyValue('--ink'), FALLBACK_INK),
    accent: parseColor(style.getPropertyValue('--accent'), FALLBACK_ACCENT)
  };
}

export function toCss([r, g, b]: Rgb, alpha: number): string {
  return `rgba(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}, ${alpha})`;
}

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia(REDUCED_MOTION_QUERY).matches;
}
