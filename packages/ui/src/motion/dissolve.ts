import type { ActionReturn } from 'svelte/action';
import type { TransitionConfig } from 'svelte/transition';
import {
  DISSOLVE_DISTORTION,
  DISSOLVE_DURATION_MS,
  DISSOLVE_MOTES,
  DISSOLVE_SPREAD_PX,
  LIQUID_DURATION_MS,
  LIQUID_THRESHOLD_PX
} from '../constants';
import type { DissolveParams, FieldPalette, LiquidParams, Mote } from '../types';
import { prefersReducedMotion, readPalette, toCss } from './palette';

const SVG_NS = 'http://www.w3.org/2000/svg';
let filterSeq = 0;

export function easeOutCubic(t: number): number {
  return 1 - (1 - t) ** 3;
}

export function moteAlpha(appear: number): number {
  return Math.max(0, Math.min(1, 4 * appear * (1 - appear)));
}

export function makeMotes(
  width: number,
  height: number,
  count: number,
  random = Math.random
): Mote[] {
  return Array.from({ length: count }, () => {
    const angle = random() * Math.PI * 2;
    const speed = 0.4 + random() * 0.8;
    return {
      x: random() * width,
      y: random() * height,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.25,
      size: 1.2 + random() * 2.2,
      phase: random() * Math.PI * 2,
      accent: random() > 0.86
    };
  });
}

class Burst {
  readonly #node: HTMLElement;
  readonly #canvas: HTMLCanvasElement;
  readonly #ctx: CanvasRenderingContext2D | null;
  readonly #svg: SVGSVGElement;
  readonly #turbulence: SVGFETurbulenceElement;
  readonly #displace: SVGFEDisplacementMapElement;
  readonly #motes: Mote[];
  readonly #palette: FieldPalette;
  readonly #spread: number;
  readonly #distortion: number;
  readonly #width: number;
  readonly #height: number;
  readonly #previousFilter: string;
  #ended = false;

  constructor(node: HTMLElement, spread: number, distortion: number) {
    this.#node = node;
    this.#spread = spread;
    this.#distortion = distortion;
    this.#palette = readPalette(node);
    const rect = node.getBoundingClientRect();
    this.#width = rect.width;
    this.#height = rect.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.#canvas = document.createElement('canvas');
    Object.assign(this.#canvas.style, {
      position: 'fixed',
      left: `${rect.left - spread}px`,
      top: `${rect.top - spread}px`,
      width: `${rect.width + spread * 2}px`,
      height: `${rect.height + spread * 2}px`,
      pointerEvents: 'none',
      zIndex: '9999'
    });
    this.#canvas.width = Math.round((rect.width + spread * 2) * dpr);
    this.#canvas.height = Math.round((rect.height + spread * 2) * dpr);
    this.#canvas.setAttribute('aria-hidden', 'true');
    this.#ctx = this.#canvas.getContext('2d');
    this.#ctx?.scale(dpr, dpr);
    document.body.append(this.#canvas);

    const id = `dash-distort-${++filterSeq}`;
    this.#svg = document.createElementNS(SVG_NS, 'svg');
    this.#svg.setAttribute('aria-hidden', 'true');
    Object.assign(this.#svg.style, { position: 'absolute', width: '0', height: '0' });
    const filter = document.createElementNS(SVG_NS, 'filter');
    filter.id = id;
    for (const [key, value] of Object.entries({
      x: '-10%',
      y: '-10%',
      width: '120%',
      height: '120%'
    })) {
      filter.setAttribute(key, value);
    }
    this.#turbulence = document.createElementNS(SVG_NS, 'feTurbulence');
    this.#turbulence.setAttribute('type', 'fractalNoise');
    this.#turbulence.setAttribute('numOctaves', '2');
    this.#turbulence.setAttribute('seed', String(filterSeq % 97));
    this.#turbulence.setAttribute('result', 'noise');
    this.#displace = document.createElementNS(SVG_NS, 'feDisplacementMap');
    this.#displace.setAttribute('in', 'SourceGraphic');
    this.#displace.setAttribute('in2', 'noise');
    this.#displace.setAttribute('xChannelSelector', 'R');
    this.#displace.setAttribute('yChannelSelector', 'G');
    filter.append(this.#turbulence, this.#displace);
    this.#svg.append(filter);
    document.body.append(this.#svg);
    this.#previousFilter = node.style.filter;
    node.style.filter = `url(#${id})`;

    const count = Math.round(
      Math.min(DISSOLVE_MOTES, Math.max(60, (rect.width * rect.height) / 900))
    );
    this.#motes = makeMotes(rect.width, rect.height, count);
  }

  frame(appear: number, time: number): void {
    if (this.#ended) return;
    const scatter = 1 - appear;
    const wave = time * 6;
    this.#turbulence.setAttribute(
      'baseFrequency',
      `${(0.008 + scatter * 0.01).toFixed(4)} ${(0.022 + Math.sin(wave) * 0.006).toFixed(4)}`
    );
    this.#displace.setAttribute('scale', (this.#distortion * scatter ** 1.4).toFixed(2));

    const ctx = this.#ctx;
    if (!ctx) return;
    const pad = this.#spread;
    ctx.clearRect(0, 0, this.#width + pad * 2, this.#height + pad * 2);
    const alpha = moteAlpha(appear);
    if (alpha <= 0.01) return;
    const travel = easeOutCubic(scatter) * pad * 1.6;
    for (const mote of this.#motes) {
      const sway = Math.sin(wave + mote.phase + mote.x * 0.02) * 6 * scatter;
      const x = pad + mote.x + mote.vx * travel + sway;
      const y = pad + mote.y + mote.vy * travel + Math.cos(wave + mote.phase) * 4 * scatter;
      ctx.fillStyle = toCss(
        mote.accent ? this.#palette.accent : this.#palette.ink,
        alpha * (mote.accent ? 0.8 : 0.42)
      );
      const r = mote.size / 2;
      ctx.beginPath();
      ctx.arc(x + r, y + r, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  end(): void {
    if (this.#ended) return;
    this.#ended = true;
    this.#node.style.filter = this.#previousFilter;
    this.#canvas.remove();
    this.#svg.remove();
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
  let burst: Burst | null = null;
  const spread = params.spread ?? DISSOLVE_SPREAD_PX;
  const distortion = params.distortion ?? DISSOLVE_DISTORTION;
  const finished = options.direction === 'out' ? 0 : 1;
  const safety = setTimeout(() => burst?.end(), delay + duration + 250);
  return {
    delay,
    duration,
    css: (t) => {
      const shown = easeOutCubic(t);
      return `opacity: ${shown}; transform: translateY(${(1 - shown) * 6}px)`;
    },
    tick: (t) => {
      burst ??= new Burst(node, spread, distortion);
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
  const burst = new Burst(node, DISSOLVE_SPREAD_PX * 0.6, DISSOLVE_DISTORTION * 0.7);
  const start = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    burst.frame(1 - Math.sin(Math.PI * t) * 0.55, t * (duration / 1000));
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
