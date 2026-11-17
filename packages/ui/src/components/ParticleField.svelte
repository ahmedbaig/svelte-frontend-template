<script lang="ts">
  import { ParticleField } from '../motion/field';
  import type { ParticleFieldOptions } from '../types';

  interface Props extends ParticleFieldOptions {
    pulseKey?: unknown;
    fixed?: boolean;
  }

  let { pulseKey, fixed = false, ...options }: Props = $props();

  let canvas = $state<HTMLCanvasElement>();
  let field: ParticleField | null = null;

  export function pulse(strength = 1): void {
    field?.pulse(strength);
  }

  export function ripple(clientX: number, clientY: number): void {
    field?.ripple(clientX, clientY);
  }

  $effect(() => {
    if (!canvas) return;
    const instance = new ParticleField(canvas, $state.snapshot(options));
    field = instance;
    return () => {
      instance.destroy();
      field = null;
    };
  });

  $effect(() => {
    void pulseKey;
    field?.pulse(0.9);
  });
</script>

<canvas bind:this={canvas} class={['field', { fixed }]} aria-hidden="true"></canvas>

<style>
  .field {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }

  .fixed {
    position: fixed;
  }
</style>
