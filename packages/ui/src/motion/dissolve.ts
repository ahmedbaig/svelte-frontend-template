import type { ActionReturn } from 'svelte/action';
import type { TransitionConfig } from 'svelte/transition';
import {
  DISSOLVE_CELL_PX,
  DISSOLVE_DURATION_MS,
  DISSOLVE_MAX_CELLS,
  DISSOLVE_MOTES,
  DISSOLVE_SOFTNESS,
  DISSOLVE_SPREAD_PX,
  LIQUID_DURATION_MS,
  LIQUID_THRESHOLD_PX
} from '../constants';
import type { DissolveParams, FieldPalette, LiquidParams, Mote } from '../types';
import { prefersReducedMotion, readPalette, toCss } from './palette';

const MASK_PROPS = ['maskImage', 'maskSize', 'maskRepeat', 'maskPosition', 'maskComposite'] as const;
const WEBKIT_MASK_PROPS = [
  'webkitMaskImage',
  'webkitMaskSize',
  'webkitMaskRepeat',
  'webkitMaskPosition',
  'webkitMaskComposite'
] as const;

export function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}

export function moteAlpha(appear: number): number {
  return Math.max(0, Math.min(1, 4 * appear * (1 - appear)));
}

export function cellAlpha(threshold: number, progress: number, softness = DISSOLVE_SOFTNESS): number {
  return Math.max(0, Math.min(1, (threshold - progress) / softness + 1));
}

export function shatterThreshold(x: number, width: number, random = Math.random): number {
  const sweep = width > 0 ? x / width : 0;
  return Math.min(0.98, 0.02 + random() * 0.72 + sweep * 0.24);
}

export function makeMotes(
  width: number,
  height: number,
  count: number,
  random = Math.random
): Mote[] {
  return Array.from({ length: count }, () => {
    const angle = random() * Math.PI * 2;
    const speed = 0.35 + random() * 0.9;
    const x = random() * width;
    return {
      x,
      y: random() * height,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.45,
      size: 0.8 + random() * 1.8,
      phase: random() * Math.PI * 2,
      accent: random() > 0.88,
      at: shatterThreshold(x, width, random)
    };
  });
}

class Shatter {
  readonly #node: HTMLElement;
  readonly #canvas: HTMLCanvasElement;
  readonly #ctx: CanvasRenderingContext2D | null;
  readonly #mask: HTMLCanvasElement;
  readonly #maskCtx: CanvasRenderingContext2D | null;
  readonly #maskData: ImageData | null;
  readonly #thresholds: Float32Array;
  readonly #motes: Mote[];
  readonly #palette: FieldPalette;
  readonly #spread: number;
  readonly #cell: number;
  readonly #width: number;
  readonly #height: number;
  readonly #saved = new Map<string, string>();
  #ended = false;

  constructor(node: HTMLElement, spread: number, cellPx: number) {
    this.#node = node;
    this.#spread = spread;
    this.#palette = readPalette(node);
    const rect = node.getBoundingClientRect();
    this.#width = Math.max(1, rect.width);
    this.#height = Math.max(1, rect.height);
    const area = this.#width * this.#height;
    this.#cell = Math.max(cellPx, Math.sqrt(area / DISSOLVE_MAX_CELLS));
    const cols = Math.max(1, Math.ceil(this.#width / this.#cell));
    const rows = Math.max(1, Math.ceil(this.#height / this.#cell));

    this.#thresholds = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        this.#thresholds[r * cols + c] = shatterThreshold(c, cols);
      }
    }
    this.#mask = document.createElement('canvas');
    this.#mask.width = cols;
    this.#mask.height = rows;
    this.#maskCtx = this.#mask.getContext('2d');
    this.#maskData = this.#maskCtx?.createImageData(cols, rows) ?? null;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.#canvas = document.createElement('canvas');
    Object.assign(this.#canvas.style, {
      position: 'fixed',
      left: `${rect.left - spread}px`,
      top: `${rect.top - spread}px`,
      width: `${this.#width + spread * 2}px`,
      height: `${this.#height + spread * 2}px`,
      pointerEvents: 'none',
      zIndex: '9999'
    });
    this.#canvas.width = Math.round((this.#width + spread * 2) * dpr);
    this.#canvas.height = Math.round((this.#height + spread * 2) * dpr);
    this.#canvas.setAttribute('aria-hidden', 'true');
    this.#ctx = this.#canvas.getContext('2d');
    this.#ctx?.scale(dpr, dpr);
    document.body.append(this.#canvas);

    const style = node.style as unknown as Record<string, string>;
    for (const key of [...MASK_PROPS, ...WEBKIT_MASK_PROPS]) this.#saved.set(key, style[key] ?? '');

    const count = Math.round(Math.min(DISSOLVE_MOTES, Math.max(120, area / 260)));
    this.#motes = makeMotes(this.#width, this.#height, count);
  }

  #paintMask(progress: number): void {
    const data = this.#maskData;
    const ctx = this.#maskCtx;
    if (!data || !ctx) return;
    const px = data.data;
    for (let i = 0; i < this.#thresholds.length; i++) {
      px[i * 4 + 3] = Math.round(cellAlpha(this.#thresholds[i], progress) * 255);
    }
    ctx.putImageData(data, 0, 0);
    const radius = this.#cell * (0.75 - Math.min(1, progress * 1.6) * 0.4);
    const dots = `radial-gradient(circle at center, #000 ${radius.toFixed(2)}px, transparent ${(radius + 0.9).toFixed(2)}px)`;
    const image = `url(${this.#mask.toDataURL()}), ${dots}`;
    const size = `100% 100%, ${this.#cell.toFixed(2)}px ${this.#cell.toFixed(2)}px`;
    const style = this.#node.style as unknown as Record<string, string>;
    style.maskImage = image;
    style.webkitMaskImage = image;
    style.maskSize = size;
    style.webkitMaskSize = size;
    style.maskRepeat = 'no-repeat, repeat';
    style.webkitMaskRepeat = 'no-repeat, repeat';
    style.maskPosition = '0 0, 0 0';
    style.webkitMaskPosition = '0 0, 0 0';
    style.maskComposite = 'intersect';
    style.webkitMaskComposite = 'source-in';
  }

  #paintMotes(progress: number, time: number): void {
    const ctx = this.#ctx;
    if (!ctx) return;
    const pad = this.#spread;
    ctx.clearRect(0, 0, this.#width + pad * 2, this.#height + pad * 2);
    for (const mote of this.#motes) {
      const age = progress - mote.at;
      if (age <= 0) continue;
      const life = Math.min(1, age / 0.42);
      const alpha = Math.min(1, age / 0.04) * (1 - life);
      if (alpha <= 0.01) continue;
      const travel = easeOutCubic(life) * pad * 1.4;
      const drift = Math.sin(time * 5 + mote.phase) * 3 * life;
      const x = pad + mote.x + mote.vx * travel + drift;
      const y = pad + mote.y + mote.vy * travel;
      ctx.fillStyle = toCss(
        mote.accent ? this.#palette.accent : this.#palette.ink,
        alpha * (mote.accent ? 0.85 : 0.5)
      );
      const r = mote.size * (1 - life * 0.5);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  frame(appear: number, time: number): void {
    if (this.#ended) return;
    const progress = Math.max(0, Math.min(1, 1 - appear));
    if (progress <= 0.001) {
      this.#restoreMask();
    } else {
      this.#paintMask(progress);
    }
    this.#paintMotes(progress, time);
  }

  #restoreMask(): void {
    const style = this.#node.style as unknown as Record<string, string>;
    for (const [key, value] of this.#saved) style[key] = value;
  }

  end(): void {
    if (this.#ended) return;
    this.#ended = true;
    this.#restoreMask();
    this.#canvas.remove();
  }
}

export function dissolve(
  node: HTMLElement,
  params: DissolveParams = {},
  options: { direction?: 'in' | 'out' | 'both' } = {}
): TransitionConfig {
  const duration = params.duration ?? DISSOLVE_DURATION_MS;
  const delay = params.delay ?? 0;
  if (prefersReducedMotion()) {
    return { delay, duration: Math.min(duration, 160), css: (t) => `opacity: ${t}` };
  }
  let burst: Shatter | null = null;
  const spread = params.spread ?? DISSOLVE_SPREAD_PX;
  const cell = params.cell ?? DISSOLVE_CELL_PX;
  const finished = options.direction === 'out' ? 0 : 1;
  const safety = setTimeout(() => burst?.end(), delay + duration + 250);
  return {
    delay,
    duration,
    css: (t) => `opacity: ${Math.min(1, t * 3)}`,
    tick: (t) => {
      burst ??= new Shatter(node, spread, cell);
      burst.frame(t, t * (duration / 1000));
      if (t === finished) {
        clearTimeout(safety);
        burst.end();
      }
    }
  };
}

export function pulse(node: HTMLElement, duration = LIQUID_DURATION_MS): void {
  if (prefersReducedMotion() || typeof requestAnimationFrame !== 'function') return;
  const burst = new Shatter(node, DISSOLVE_SPREAD_PX * 0.6, DISSOLVE_CELL_PX);
  const start = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    burst.frame(1 - Math.sin(Math.PI * t) * 0.45, t * (duration / 1000));
    if (t < 1) requestAnimationFrame(step);
    else burst.end();
  };
  requestAnimationFrame(step);
}

export function liquid(node: HTMLElement, params: LiquidParams = {}): ActionReturn<LiquidParams> {
  let current = params;
  let size = { width: node.offsetWidth, height: node.offsetHeight };
  let busy = false;
  const run = () => {
    if (busy) return;
    busy = true;
    pulse(node, current.duration);
    setTimeout(() => (busy = false), current.duration ?? LIQUID_DURATION_MS);
  };
  const observer =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          const next = { width: node.offsetWidth, height: node.offsetHeight };
          const threshold = current.threshold ?? LIQUID_THRESHOLD_PX;
          const moved =
            Math.abs(next.width - size.width) > threshold ||
            Math.abs(next.height - size.height) > threshold;
          size = next;
          if (moved) run();
        });
  observer?.observe(node);
  return {
    update(next) {
      const changed = next.key !== current.key;
      current = next;
      if (changed) run();
    },
    destroy() {
      observer?.disconnect();
    }
  };
}
