import {
  FIELD_AMPLITUDE,
  FIELD_BUDGET_FRAMES,
  FIELD_DENSITY,
  FIELD_MAX_DPR,
  FIELD_MAX_PARTICLES,
  FIELD_MAX_RIPPLES,
  FIELD_MIN_PARTICLES,
  FIELD_PULSE_DECAY,
  FIELD_RIPPLE_LIFE_S,
  FIELD_SLOW_FRAME_MS,
  FIELD_SPACING_PX,
  FIELD_SPEED
} from '../constants';
import type { FieldPalette, GridSize, ParticleFieldOptions, Ripple } from '../types';
import { prefersReducedMotion, readPalette } from './palette';

const VERTEX = `#version 300 es
precision highp float;
in vec2 a_grid;
in float a_seed;
uniform float u_time;
uniform vec2 u_res;
uniform float u_amp;
uniform float u_pulse;
uniform float u_point;
uniform vec3 u_ripples[${FIELD_MAX_RIPPLES}];
out float v_alpha;
out float v_accent;
void main() {
  vec2 p = a_grid;
  float t = u_time;
  float w = sin(p.x * 6.0 + t * 0.6) * 0.5
    + sin(p.x * 13.0 - t * 0.9 + p.y * 4.0) * 0.25
    + sin((p.x + p.y) * 9.0 + t * 0.4) * 0.25;
  float depth = 0.5 + 0.5 * w;
  vec2 offset = vec2(sin(p.y * 7.0 + t * 0.5) * 0.004, w * 0.022) * u_amp;
  vec2 c = p - 0.5;
  offset += normalize(c + 1e-4) * u_pulse * 0.035 * (0.5 + 0.5 * sin(a_seed * 6.2831 + t * 3.0));
  float aspect = u_res.x / max(u_res.y, 1.0);
  float ring = 0.0;
  for (int i = 0; i < ${FIELD_MAX_RIPPLES}; i++) {
    vec3 r = u_ripples[i];
    if (r.z < 0.0) continue;
    vec2 d = p - r.xy;
    d.x *= aspect;
    float dist = length(d);
    float radius = r.z * 0.32;
    float fade = 1.0 - r.z / ${FIELD_RIPPLE_LIFE_S.toFixed(1)};
    float band = exp(-pow((dist - radius) * 16.0, 2.0)) * fade;
    vec2 dir = normalize(d + 1e-4);
    dir.x /= aspect;
    offset += dir * band * 0.03;
    ring += band;
  }
  vec2 pos = (p + offset) * 2.0 - 1.0;
  gl_Position = vec4(pos.x, -pos.y, 0.0, 1.0);
  gl_PointSize = u_point * (0.55 + depth * 0.9 + ring * 1.4);
  v_alpha = clamp(0.08 + depth * 0.26 + ring * 0.55 + u_pulse * 0.12, 0.0, 0.9);
  v_accent = clamp(step(0.92, a_seed) + ring * 1.5, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision mediump float;
uniform vec3 u_ink;
uniform vec3 u_accent;
in float v_alpha;
in float v_accent;
out vec4 color;
void main() {
  float d = length(gl_PointCoord - 0.5);
  if (d > 0.5) discard;
  float a = v_alpha * smoothstep(0.5, 0.32, d);
  vec3 tint = mix(u_ink, u_accent, v_accent);
  color = vec4(tint * a, a);
}`;

export function gridFor(
  width: number,
  height: number,
  density = FIELD_DENSITY,
  max = FIELD_MAX_PARTICLES
): GridSize {
  const spacing = FIELD_SPACING_PX / Math.sqrt(Math.max(density, 0.05));
  let cols = Math.max(2, Math.round(width / spacing));
  let rows = Math.max(2, Math.round(height / spacing));
  if (cols * rows > max) {
    const scale = Math.sqrt(max / (cols * rows));
    cols = Math.max(2, Math.floor(cols * scale));
    rows = Math.max(2, Math.floor(rows * scale));
  }
  return { cols, rows };
}

export function decayPulse(pulse: number, dt: number): number {
  return Math.max(0, pulse - pulse * FIELD_PULSE_DECAY * dt - 0.0005);
}

export class FrameBudget {
  #samples: number[] = [];

  constructor(
    readonly frames = FIELD_BUDGET_FRAMES,
    readonly slowMs = FIELD_SLOW_FRAME_MS
  ) {}

  record(ms: number): boolean {
    this.#samples.push(ms);
    if (this.#samples.length < this.frames) return false;
    const avg = this.#samples.reduce((sum, value) => sum + value, 0) / this.#samples.length;
    this.#samples = [];
    return avg > this.slowMs;
  }
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  gl.deleteShader(shader);
  return null;
}

function link(gl: WebGL2RenderingContext): WebGLProgram | null {
  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

export class ParticleField {
  readonly supported: boolean;
  readonly #canvas: HTMLCanvasElement;
  readonly #gl: WebGL2RenderingContext | null;
  readonly #program: WebGLProgram | null;
  readonly #vao: WebGLVertexArrayObject | null;
  readonly #buffer: WebGLBuffer | null;
  readonly #uniforms: Record<string, WebGLUniformLocation | null> = {};
  readonly #budget = new FrameBudget();
  readonly #ripples: Ripple[] = [];
  readonly #reduced: boolean;
  readonly #cleanup: Array<() => void> = [];
  #options: Required<Omit<ParticleFieldOptions, 'palette' | 'reducedMotion'>>;
  #palette: FieldPalette;
  #count = 0;
  #pulse = 0;
  #time = 0;
  #last = 0;
  #frame = 0;
  #visible = true;
  #running = false;
  #lastMoveRipple = 0;

  constructor(canvas: HTMLCanvasElement, options: ParticleFieldOptions = {}) {
    this.#canvas = canvas;
    this.#options = {
      density: options.density ?? FIELD_DENSITY,
      amplitude: options.amplitude ?? FIELD_AMPLITUDE,
      speed: options.speed ?? FIELD_SPEED,
      maxDpr: options.maxDpr ?? FIELD_MAX_DPR,
      maxParticles: options.maxParticles ?? FIELD_MAX_PARTICLES,
      interactive: options.interactive ?? true
    };
    this.#palette = options.palette ?? readPalette(canvas);
    this.#reduced = options.reducedMotion ?? prefersReducedMotion();
    this.#gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      premultipliedAlpha: true,
      powerPreference: 'low-power'
    });
    const gl = this.#gl;
    this.#program = gl ? link(gl) : null;
    this.#vao = gl && this.#program ? gl.createVertexArray() : null;
    this.#buffer = gl && this.#program ? gl.createBuffer() : null;
    this.supported = !!(gl && this.#program && this.#vao && this.#buffer);
    if (!this.supported || !gl || !this.#program) return;

    for (const name of [
      'u_time',
      'u_res',
      'u_amp',
      'u_pulse',
      'u_point',
      'u_ripples',
      'u_ink',
      'u_accent'
    ]) {
      this.#uniforms[name] = gl.getUniformLocation(this.#program, name);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.#watch();
    this.resize();
    if (this.#reduced) this.#draw();
    else this.start();
  }

  ripple(clientX: number, clientY: number): void {
    if (!this.supported || this.#reduced) return;
    const rect = this.#canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    this.#ripples.push({
      x: (clientX - rect.left) / rect.width,
      y: (clientY - rect.top) / rect.height,
      at: this.#time
    });
    if (this.#ripples.length > FIELD_MAX_RIPPLES) this.#ripples.shift();
  }

  pulse(strength = 1): void {
    if (!this.supported || this.#reduced) return;
    this.#pulse = Math.min(1.5, this.#pulse + strength);
  }

  resize(): void {
    const gl = this.#gl;
    if (!gl || !this.supported) return;
    const dpr = Math.min(window.devicePixelRatio || 1, this.#options.maxDpr);
    const width = Math.max(1, this.#canvas.clientWidth);
    const height = Math.max(1, this.#canvas.clientHeight);
    this.#canvas.width = Math.round(width * dpr);
    this.#canvas.height = Math.round(height * dpr);
    gl.viewport(0, 0, this.#canvas.width, this.#canvas.height);
    this.#build(gridFor(width, height, this.#options.density, this.#options.maxParticles));
    if (this.#reduced) this.#draw();
  }

  start(): void {
    if (!this.supported || this.#reduced || this.#running) return;
    this.#running = true;
    this.#last = performance.now();
    this.#frame = requestAnimationFrame(this.#tick);
  }

  stop(): void {
    this.#running = false;
    cancelAnimationFrame(this.#frame);
  }

  destroy(): void {
    this.stop();
    for (const undo of this.#cleanup) undo();
    const gl = this.#gl;
    if (!gl) return;
    gl.deleteBuffer(this.#buffer);
    gl.deleteVertexArray(this.#vao);
    gl.deleteProgram(this.#program);
  }

  get count(): number {
    return this.#count;
  }

  #build({ cols, rows }: GridSize): void {
    const gl = this.#gl;
    if (!gl || !this.#program) return;
    const data = new Float32Array(cols * rows * 3);
    let i = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const jitter = ((c * 928371 + r * 123457) % 1000) / 1000;
        data[i++] = (c + 0.5 + (jitter - 0.5) * 0.6) / cols;
        data[i++] = (r + 0.5 + (((jitter * 7) % 1) - 0.5) * 0.6) / rows;
        data[i++] = ((c * 7919 + r * 104729) % 1000) / 1000;
      }
    }
    this.#count = cols * rows;
    gl.bindVertexArray(this.#vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    const grid = gl.getAttribLocation(this.#program, 'a_grid');
    const seed = gl.getAttribLocation(this.#program, 'a_seed');
    gl.enableVertexAttribArray(grid);
    gl.vertexAttribPointer(grid, 2, gl.FLOAT, false, 12, 0);
    gl.enableVertexAttribArray(seed);
    gl.vertexAttribPointer(seed, 1, gl.FLOAT, false, 12, 8);
    gl.bindVertexArray(null);
  }

  #draw(): void {
    const gl = this.#gl;
    if (!gl || !this.#program) return;
    const u = this.#uniforms;
    const dpr = this.#canvas.width / Math.max(1, this.#canvas.clientWidth);
    const ripples = new Float32Array(FIELD_MAX_RIPPLES * 3).fill(-1);
    this.#ripples.forEach((r, index) => {
      ripples.set([r.x, r.y, this.#time - r.at], index * 3);
    });
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.#program);
    gl.uniform1f(u.u_time ?? null, this.#time);
    gl.uniform2f(u.u_res ?? null, this.#canvas.width, this.#canvas.height);
    gl.uniform1f(u.u_amp ?? null, this.#options.amplitude);
    gl.uniform1f(u.u_pulse ?? null, this.#pulse);
    gl.uniform1f(u.u_point ?? null, 2.2 * dpr);
    gl.uniform3fv(u.u_ripples ?? null, ripples);
    gl.uniform3fv(u.u_ink ?? null, this.#palette.ink);
    gl.uniform3fv(u.u_accent ?? null, this.#palette.accent);
    gl.bindVertexArray(this.#vao);
    gl.drawArrays(gl.POINTS, 0, this.#count);
    gl.bindVertexArray(null);
  }

  #tick = (now: number): void => {
    if (!this.#running) return;
    const ms = now - this.#last;
    this.#last = now;
    const dt = Math.min(ms, 64) / 1000;
    this.#time += dt * this.#options.speed;
    this.#pulse = decayPulse(this.#pulse, dt);
    for (let i = this.#ripples.length - 1; i >= 0; i--) {
      const ripple = this.#ripples[i];
      if (ripple && this.#time - ripple.at > FIELD_RIPPLE_LIFE_S) this.#ripples.splice(i, 1);
    }
    this.#draw();
    if (this.#budget.record(ms) && this.#count > FIELD_MIN_PARTICLES) {
      this.#options.density /= 2;
      this.resize();
    }
    if (this.#visible) this.#frame = requestAnimationFrame(this.#tick);
    else this.#running = false;
  };

  #watch(): void {
    const onVisibility = () => this.#setVisible(!document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    this.#cleanup.push(() => document.removeEventListener('visibilitychange', onVisibility));

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => this.resize());
      observer.observe(this.#canvas);
      this.#cleanup.push(() => observer.disconnect());
    }

    if (typeof IntersectionObserver !== 'undefined') {
      const observer = new IntersectionObserver(([entry]) => {
        this.#setVisible(!!entry?.isIntersecting && !document.hidden);
      });
      observer.observe(this.#canvas);
      this.#cleanup.push(() => observer.disconnect());
    }

    const host = this.#canvas.parentElement;
    if (!this.#options.interactive || !host) return;
    const onDown = (event: PointerEvent) => this.ripple(event.clientX, event.clientY);
    const onMove = (event: PointerEvent) => {
      if (this.#time - this.#lastMoveRipple < 0.9) return;
      this.#lastMoveRipple = this.#time;
      this.ripple(event.clientX, event.clientY);
    };
    host.addEventListener('pointerdown', onDown);
    host.addEventListener('pointermove', onMove);
    this.#cleanup.push(() => {
      host.removeEventListener('pointerdown', onDown);
      host.removeEventListener('pointermove', onMove);
    });
  }

  #setVisible(visible: boolean): void {
    this.#visible = visible;
    if (visible) this.start();
  }
}
