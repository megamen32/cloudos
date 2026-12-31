<script lang="ts">
	import HubAddress from '../apps/Settings/HubAddress.svelte';
	import { connection } from '🍎/state/connection.svelte';
	import { acceptSetup, appsToAdd, setup, takeSetupLink } from '🍎/state/defaults.svelte';

	let dialog: HTMLDialogElement;
	const open = $derived(!!setup.offer || connection.prompt);
	const defaults = $derived(setup.offer?.defaults);
	const apps = $derived(appsToAdd());

	$effect(() => {
		if (open && !dialog.open) dialog.showModal();
		else if (!open && dialog.open) dialog.close();
	});

	function dismiss() {
		if (connection.busy && !setup.offer) return;
		if (setup.offer) setup.offer = null;
		else connection.prompt = false;
	}

	/** A second Escape closes the dialog past `cancel`: the state has to follow. */
	function closed() {
		if (!open || dialog.open) return;
		setup.offer = null;
		connection.prompt = false;
	}

	function cancel(event: Event) {
		event.preventDefault();
		dismiss();
	}
</script>

<svelte:window onhashchange={takeSetupLink} />

<dialog bind:this={dialog} oncancel={cancel} onclose={closed} aria-labelledby="connect-title">
	<div class="content">
		<h2 id="connect-title">{setup.offer ? 'Настройка стола' : 'Подключение к BezHands'}</h2>
		{#if setup.offer}
			{#if defaults}
				<p><strong>Адрес BezHands:</strong> {defaults.hub}</p>
				{#if defaults.browser}<p><strong>Адрес браузера:</strong> {defaults.browser}</p>{/if}
				{#if defaults.assistant}<p><strong>Адрес помощника:</strong> {defaults.assistant}</p>{/if}
				{#if apps.length}
					<p>Будут добавлены в Dock:</p>
					<ul>
						{#each apps as app (app.url)}
							<li><strong>{app.title}</strong> — {app.url}</li>
						{/each}
					</ul>
				{:else}
					<p>Новых приложений нет.</p>
				{/if}
				<p>Подключайте только знакомые адреса.</p>
			{:else}
				<p role="alert">Ссылка настройки неверна или в ней нет адреса BezHands.</p>
			{/if}
		{:else if connection.prompt}
			<HubAddress forLogin />
		{/if}
		<div class="actions">
			<button type="button" onclick={dismiss} disabled={connection.busy && !setup.offer}>{setup.offer && defaults ? 'Отмена' : 'Закрыть'}</button>
			{#if defaults}
				<button type="button" class="primary" onclick={acceptSetup} disabled={connection.busy}>Подключить</button>
			{/if}
		</div>
	</div>
</dialog>

<style>
	dialog { position: fixed; inset: 0; margin: auto; width: min(440px, calc(100% - 24px)); max-height: calc(100% - 26px); padding: 0; border: 1px solid var(--window-line); border-radius: 14px; background: var(--window-surface); color: var(--system-color-dark); box-shadow: 0 18px 55px #0005; }
	dialog::backdrop { background: #0005; }
	.content { display: grid; gap: 12px; padding: 16px; overflow-wrap: anywhere; line-height: 1.4; }
	h2 { font-weight: 600; }
	strong { font-weight: 600; }
	ul { list-style: disc; padding-inline-start: 20px; }
	.actions { display: flex; justify-content: flex-end; gap: 6px; }
	button { min-height: 34px; padding: 4px 8px; border: 1px solid var(--window-line); border-radius: 6px; background: var(--window-bar); cursor: pointer; }
	.primary { background: var(--system-color-primary); color: var(--system-color-primary-contrast); }
</style>
