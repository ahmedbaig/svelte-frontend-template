<script lang="ts">
  import type { LoginValues } from '../types';
  import Button from './Button.svelte';
  import Eyebrow from './Eyebrow.svelte';
  import Input from './Input.svelte';
  import Panel from './Panel.svelte';

  interface Props {
    busy?: boolean;
    error?: string | null;
    fieldErrors?: Record<string, string>;
    note?: string;
    email?: string;
    onlogin: (values: LoginValues) => void;
  }

  let {
    busy = false,
    error = null,
    fieldErrors = {},
    note,
    email = $bindable(''),
    onlogin
  }: Props = $props();

  let password = $state('');

  function submit(event: SubmitEvent) {
    event.preventDefault();
    onlogin({ email, password });
  }
</script>

<Panel class="login-form">
  <form onsubmit={submit} aria-busy={busy}>
    <Eyebrow index="00">Sign in</Eyebrow>
    <h2>Welcome <em>home</em></h2>
    {#if note}<p class="note">{note}</p>{/if}
    <Input
      label="Email"
      type="email"
      bind:value={email}
      autocomplete="username"
      required
      error={fieldErrors.email}
    />
    <Input
      label="Password"
      type="password"
      bind:value={password}
      autocomplete="current-password"
      required
      error={fieldErrors.password}
    />
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    <Button variant="primary" type="submit" disabled={busy}>
      {busy ? 'Signing in' : 'Sign in'}
    </Button>
  </form>
</Panel>

<style>
  :global(.login-form) {
    width: min(400px, 100%);
  }

  form {
    display: grid;
    gap: 16px;
  }

  h2 {
    font-size: var(--size-section);
  }

  .note {
    margin: 0;
    font-size: var(--size-small);
    color: var(--ink-60);
  }

  .error {
    margin: 0;
    padding: 10px 12px;
    border-left: 2px solid var(--danger);
    background: var(--danger-wash);
    font-size: var(--size-small);
    color: var(--danger);
  }
</style>
