<script lang="ts">
	import { listComputers, type Computer } from '🍎/lib/bezhands/client';
	import { browserEndpoint } from '🍎/lib/site-apps/frame';
	import { chooseDeskMachine, connection, login, logout } from '🍎/state/connection.svelte';
	import { browserSettings } from '🍎/state/registry.svelte';

	let address = $state('');
	let message = $state('');
	let machines = $state<Computer[]>([]);
	let loadError = $state('');
	$effect(() => { address = browserSettings.url; });

	$effect(() => {
		let live = true;
		if (connection.status === 'ready') {
			loadError = '';
			void listComputers().then((items) => {
				if (live) machines = items.filter((item) => item.online);
			}).catch(() => { if (live) loadError = 'Не удалось получить список машин.'; });
		} else machines = [];
		return () => { live = false; };
	});

	function save(event: SubmitEvent) {
		event.preventDefault();
		const url = browserEndpoint(address);
		if (address.trim() && !url) {
			message = 'Введите HTTPS-адрес браузера.';
			return;
		}
		browserSettings.url = url?.href ?? '';
		message = 'Сохранено.';
	}
</script>

<div class="settings">
	<form onsubmit={save}>
		<label for="browser-address">Адрес браузера</label>
		<div class="row">
			<input id="browser-address" bind:value={address} oninput={() => (message = '')} type="url" autocomplete="off" />
			<button>Сохранить</button>
		</div>
		{#if message}<p role="status">{message}</p>{/if}
	</form>

	<section aria-label="Подключение">
		<h2>Подключение к BezHands</h2>
		{#if connection.status === 'ready'}
			<button onclick={logout}>Выйти</button>
			<label for="desk-machine">Где хранить рабочий стол</label>
			<select id="desk-machine" value={connection.desk_machine} onchange={(e) => chooseDeskMachine(e.currentTarget.value)}>
				<option value="">Только здесь</option>
				{#each machines as machine (machine.id)}
					<option value={machine.id}>{machine.name}</option>
				{/each}
			</select>
			{#if loadError}<p role="alert">{loadError}</p>{/if}
			{#if connection.desk_message}<p role="status">{connection.desk_message}</p>{/if}
		{:else if connection.status === 'signed_out'}
			<button onclick={login}>Войти</button>
		{/if}
		{#if connection.message}<p role="status">{connection.message}</p>{/if}
	</section>
</div>

<style>
	.settings { display: grid; align-content: start; gap: 18px; padding: 14px; }
	form, section { display: grid; gap: 7px; justify-items: start; }
	section { padding-top: 12px; border-top: 1px solid var(--window-line); }
	h2, label { font-size: .95rem; font-weight: 600; }
	.row { display: flex; width: 100%; gap: 6px; }
	input, select, button { min-height: 34px; min-width: 0; border: 1px solid var(--window-line); border-radius: 6px; padding: 4px 8px; }
	input { flex: 1; }
	button { background: var(--window-bar); cursor: pointer; }
	p { font-size: .85rem; }
</style>
