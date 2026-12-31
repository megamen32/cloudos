<script lang="ts">
	import { beginLogin, changeHub, connection } from '🍎/state/connection.svelte';

	const { forLogin = false }: { forLogin?: boolean } = $props();
	const id = $props.id();
	let address = $state('');
	let error = $state('');
	let saved = $state(false);
	const message = $derived(error || (forLogin ? connection.message : ''));
	$effect(() => { address = connection.hub; });

	function submit(event: SubmitEvent) {
		event.preventDefault();
		error = changeHub(address, forLogin);
		if (error) return;
		address = connection.hub;
		if (forLogin) void beginLogin();
		else saved = true;
	}

	function edit() {
		error = '';
		saved = false;
		if (forLogin) connection.message = '';
	}
</script>

<form onsubmit={submit}>
	<label for={id}>Адрес BezHands</label>
	<div class="row">
		<input {id} bind:value={address} oninput={edit} type="text" inputmode="url"
			autocomplete="off" autocapitalize="off" spellcheck="false"
			aria-describedby={message ? id + '-error' : undefined} aria-invalid={!!error}
			disabled={connection.busy} />
		<button disabled={connection.busy}>{forLogin ? 'Войти' : 'Сохранить'}</button>
	</div>
	{#if message}<p id={id + '-error'} role="alert">{message}</p>
	{:else if saved}<p role="status">Адрес сохранён.</p>{/if}
</form>

<style>
	form { display: grid; gap: 7px; }
	label { font-size: .95rem; font-weight: 600; }
	.row { display: flex; gap: 6px; }
	input, button { font: inherit; color: inherit; min-height: 34px; min-width: 0; border: 1px solid var(--window-line); border-radius: 6px; padding: 4px 8px; }
	input { flex: 1; background: var(--window-surface); color-scheme: light; }
	:global(body.dark) input { color-scheme: dark; }
	button { background: var(--window-bar); cursor: pointer; }
	p { font-size: .85rem; line-height: 1.35; overflow-wrap: anywhere; }
</style>
