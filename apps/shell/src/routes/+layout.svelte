<script lang="ts">
  import '@dashboard/ui/styles.css';
  import { page } from '$app/state';
  import LoginScreen from '#lib/components/LoginScreen.svelte';
  import Rail from '#lib/components/Rail.svelte';
  import { LAB_PATH, ROUTE_PULSE, SPLASH_MIN_MS } from '#lib/constants.ts';
  import { apiBase, authMode, manifestUrl } from '#lib/env.ts';
  import { Shell, provideShell } from '#lib/shell/shell.svelte.ts';
  import { canDevLogin } from '@dashboard/sdk';
  import {
    Button,
    EmptyState,
    Panel,
    ParticleField,
    Splash,
    enter
  } from '@dashboard/ui';
  import { onMount, type Snippet } from 'svelte';

  let { children }: { children: Snippet } = $props();

  const shell = provideShell(new Shell({ apiBase, manifestUrl, authMode }));
  const devLoginAllowed = canDevLogin(location.hostname);
  const route = $derived(page.url.pathname);
  const isLab = $derived(route.startsWith(LAB_PATH));

  let ready = $state(false);
  let field = $state<ReturnType<typeof ParticleField>>();

  onMount(() => {
    const minimum = new Promise((resolve) => setTimeout(resolve, SPLASH_MIN_MS));
    void Promise.all([shell.start(), minimum]).then(() => {
      ready = true;
    });
  });

  $effect(() => {
    void route;
    field?.pulse(ROUTE_PULSE);
  });
</script>

<Splash visible={!ready && !isLab} title="Home" accent="dashboard" status="Loading session" />

{#if isLab}
  {@render children()}
{:else if ready}
  {#if shell.session.user}
    <div class="frame">
      <ParticleField bind:this={field} fixed density={0.6} amplitude={0.8} interactive={false} />
      <Rail modules={shell.modules} />
      <div class="main">
        <header class="top">
          <span class="label">{shell.session.user.name} — {shell.session.user.email}</span>
          <Button size="sm" onclick={() => shell.session.logout()}>Sign out</Button>
        </header>
        {#key route}
          <main in:enter>{@render children()}</main>
        {/key}
      </div>
    </div>
  {:else if shell.session.status === 'error'}
    <div class="center">
      <Panel>
        <EmptyState
          label={shell.session.error?.code ?? '500'}
          title="Could not load the session"
          message={shell.session.error?.message ?? 'Try again in a moment.'}
        />
      </Panel>
    </div>
  {:else}
    <LoginScreen {shell} {devLoginAllowed} />
  {/if}
{/if}

<style>
  .frame {
    position: relative;
    display: grid;
    grid-template-columns: 200px minmax(0, 1fr);
    min-height: 100vh;
  }

  .main {
    position: relative;
    min-width: 0;
    padding: 20px var(--space-gutter) 64px;
  }

  .top {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 14px;
    min-height: 32px;
    margin-bottom: 24px;
  }

  .label {
    font-family: var(--font-mono);
    font-size: var(--size-label);
    letter-spacing: var(--tracking-label);
    text-transform: uppercase;
    color: var(--ink-60);
  }

  main {
    max-width: 1280px;
  }

  .center {
    display: grid;
    place-items: center;
    min-height: 100vh;
    padding: 16px;
  }

  @media (max-width: 760px) {
    .frame {
      grid-template-columns: minmax(0, 1fr);
    }

    .main {
      padding: 16px 16px 48px;
    }
  }
</style>
