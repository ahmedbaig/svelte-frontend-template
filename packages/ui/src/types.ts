export interface DevLoginValues {
  email: string;
  name: string;
  roles: string[];
  features: string[];
}

export interface LoginValues {
  email: string;
  password: string;
}

export interface Column {
  key: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  width?: string;
}

export type DotStatus = 'ok' | 'live' | 'pending' | 'down';

export type ToastTone = 'info' | 'success' | 'error';

export interface ToastInput {
  tone?: ToastTone;
  title: string;
  message?: string;
  meta?: string;
  timeoutMs?: number;
}

export interface ToastItem extends Required<Omit<ToastInput, 'message' | 'meta'>> {
  id: number;
  message?: string;
  meta?: string;
}

export interface ErrorLike {
  message: string;
  requestId?: string;
}

export type Rgb = [number, number, number];

export interface FieldPalette {
  ink: Rgb;
  accent: Rgb;
}

export interface ParticleFieldOptions {
  density?: number;
  amplitude?: number;
  speed?: number;
  maxDpr?: number;
  maxParticles?: number;
  interactive?: boolean;
  palette?: FieldPalette;
  reducedMotion?: boolean;
}

export interface GridSize {
  cols: number;
  rows: number;
}

export interface Ripple {
  x: number;
  y: number;
  at: number;
}

export type DissolveMode = 'in' | 'out' | 'pulse';

export interface DissolveParams {
  duration?: number;
  delay?: number;
  mode?: DissolveMode;
  spread?: number;
  cell?: number;
}

export interface LiquidParams {
  key?: unknown;
  threshold?: number;
  duration?: number;
}

export interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  accent: boolean;
  at: number;
}
