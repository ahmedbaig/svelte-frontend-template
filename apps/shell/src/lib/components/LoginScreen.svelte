<script lang="ts">
  import type { DevLoginValues, LoginValues } from '@dashboard/ui';
  import { DevLogin, LoginForm, ParticleField, dissolve } from '@dashboard/ui';
  import { DEV_SCOPES, DEV_SELECTED_SCOPES, LOGIN_PULSE } from '../constants.ts';
  import type { Shell } from '../shell/shell.svelte.ts';

  interface Props {
    shell: Shell;
    devLoginAllowed: boolean;
  }

  let { shell, devLoginAllowed }: Props = $props();

  let busy = $state(false);
  let field = $state<ReturnType<typeof ParticleField>>();
  const session = $derived(shell.session);
  const error = $derived(session.error?.message ?? null);
  const note = $derived(
    session.revokedReason
      ? `You were signed out on this device (${session.revokedReason}).`
      : undefined
  );
  const fieldErrors = $derived(session.error?.fieldErrors() ?? {});

  async function signIn(run: () => Promise<void>) {
    busy = true;
    field?.pulse(LOGIN_PULSE);
    try {
      await run();
    } finally {
      busy = false;
    }
  }

  const login = (values: LoginValues) => signIn(() => session.login(values));
  const devLogin = (values: DevLoginValues) => signIn(() => session.devLogin(values));
</script>

<div class="screen" data-login-screen>
  <ParticleField bind:this={field} density={1.1} amplitude={1.2} />
  <div class="card" in:dissolve={{ duration: 760 }}>
    {#if session.mode === 'dev' && devLoginAllowed}
      <DevLogin scopes={DEV_SCOPES} selected={DEV_SELECTED_SCOPES} {busy} onlogin={devLogin} />
    {:else}
      <LoginForm {busy} {error} {fieldErrors} {note} onlogin={login} />
    {/if}
  </div>
</div>

<style>
  .screen {
    position: relative;
    display: grid;
    place-items: center;
    min-height: 100vh;
    padding: 16px;
    overflow: hidden;
    background: var(--fields), var(--paper);
  }

  .card {
    position: relative;
    z-index: 1;
    display: grid;
    justify-items: center;
    width: 100%;
  }
</style>
