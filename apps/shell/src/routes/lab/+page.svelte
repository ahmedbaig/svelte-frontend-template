<script lang="ts">
  import { Button, Eyebrow, Panel, ParticleField, Stat, dissolve, liquid } from '@dashboard/ui';

  let field = $state<ReturnType<typeof ParticleField>>();
  let shown = $state(true);
  let wide = $state(false);
  let version = $state(0);
</script>

<svelte:head><title>Lab — Dashboard</title></svelte:head>

<div class="lab" data-lab>
  <ParticleField bind:this={field} fixed />
  <div class="content">
    <header class="head">
      <Eyebrow index={0}>Lab</Eyebrow>
      <h1>Particle <em>waves</em></h1>
      <p class="note">
        Background field, containers shattering into dots and reforming. Click anywhere to ripple.
      </p>
    </header>

    <div class="controls">
      <Button variant="primary" onclick={() => field?.pulse(1.2)}>Pulse field</Button>
      <Button onclick={() => (shown = !shown)}>{shown ? 'Dissolve' : 'Reform'} panel</Button>
      <Button onclick={() => (wide = !wide)}>Resize panel</Button>
      <Button onclick={() => (version += 1)}>Swap content</Button>
    </div>

    <div class="stage">
      {#if shown}
        <div class="slot" transition:dissolve data-lab-panel>
          <Panel>
            <Eyebrow index={1}>Container</Eyebrow>
            <p class="title">Dissolves into particles and reforms with a ripple</p>
          </Panel>
        </div>
      {/if}

      <div class={['slot', { wide }]} use:liquid={{ key: version }} data-lab-liquid>
        <Panel>
          <Eyebrow index={2}>Liquid</Eyebrow>
          <Stat label="Version" value={String(version)} />
        </Panel>
      </div>
    </div>
  </div>
</div>

<style>
  .lab {
    position: relative;
    min-height: 100vh;
    background: var(--fields), var(--paper);
  }

  .content {
    position: relative;
    display: grid;
    gap: var(--space-gap);
    max-width: 1080px;
    margin: 0 auto;
    padding: 48px var(--space-gutter);
  }

  .head {
    display: grid;
    gap: 10px;
    padding-bottom: 16px;
    border-bottom: 1px solid var(--line);
  }

  h1 {
    font-size: var(--size-title);
  }

  .note {
    margin: 0;
    color: var(--ink-60);
  }

  .controls {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  .stage {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    gap: var(--space-gap);
    align-items: start;
  }

  .slot {
    width: 100%;
    max-width: 420px;
    transition: max-width var(--duration) var(--ease);
  }

  .slot.wide {
    max-width: 100%;
  }

  .title {
    margin: 12px 0 0;
    font-family: var(--font-display);
    font-size: var(--size-panel);
    font-weight: 700;
  }
</style>
