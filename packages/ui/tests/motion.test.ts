import { describe, expect, it } from 'vitest';
import {
  FIELD_MAX_PARTICLES,
  FrameBudget,
  ParticleFieldEngine,
  decayPulse,
  dissolve,
  easeOutCubic,
  gridFor,
  makeMotes,
  moteAlpha,
  parseColor
} from '../src';

describe('gridFor', () => {
  it('spaces particles by density and caps the total', () => {
    const grid = gridFor(1400, 900);
    expect(grid.cols * grid.rows).toBeLessThanOrEqual(FIELD_MAX_PARTICLES);
    expect(grid.cols).toBeGreaterThan(grid.rows);
    const dense = gridFor(4000, 3000, 4);
    expect(dense.cols * dense.rows).toBeLessThanOrEqual(FIELD_MAX_PARTICLES);
  });
});

describe('motion helpers', () => {
  it('decays the pulse to zero', () => {
    let pulse = 1;
    for (let i = 0; i < 300; i++) pulse = decayPulse(pulse, 1 / 60);
    expect(pulse).toBe(0);
  });

  it('flags a slow frame budget only after enough samples', () => {
    const budget = new FrameBudget(3, 20);
    expect(budget.record(40)).toBe(false);
    expect(budget.record(40)).toBe(false);
    expect(budget.record(40)).toBe(true);
    expect([10, 10, 10].map((ms) => budget.record(ms))).toEqual([false, false, false]);
  });

  it('peaks mote alpha mid transition', () => {
    expect(moteAlpha(0)).toBe(0);
    expect(moteAlpha(1)).toBe(0);
    expect(moteAlpha(0.5)).toBe(1);
    expect(easeOutCubic(1)).toBe(1);
  });

  it('places motes inside the box', () => {
    const motes = makeMotes(100, 50, 40);
    expect(motes).toHaveLength(40);
    expect(motes.every((m) => m.x >= 0 && m.x <= 100 && m.y >= 0 && m.y <= 50)).toBe(true);
  });

  it('parses hex and rgb tokens', () => {
    expect(parseColor('#2d81ff')).toEqual([45 / 255, 129 / 255, 1]);
    expect(parseColor('#fff')).toEqual([1, 1, 1]);
    expect(parseColor('rgb(16, 16, 20)')).toEqual([16 / 255, 16 / 255, 20 / 255]);
    expect(parseColor('', '#000000')).toEqual([0, 0, 0]);
  });
});

describe('without WebGL or with reduced motion', () => {
  it('reports unsupported instead of throwing', () => {
    const canvas = document.createElement('canvas');
    document.body.append(canvas);
    const field = new ParticleFieldEngine(canvas, { reducedMotion: true });
    expect(field.supported).toBe(false);
    field.pulse();
    field.destroy();
  });

  it('falls back to a plain fade', () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: true,
      media: query
    })) as typeof window.matchMedia;
    const config = dissolve(document.createElement('div'));
    window.matchMedia = original;
    expect(config.tick).toBeUndefined();
    expect(config.css?.(0.5, 0.5)).toBe('opacity: 0.5');
  });
});
