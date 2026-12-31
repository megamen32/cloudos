<script lang="ts">
	import HubAddress from './HubAddress.svelte';
	import { currentSetupLink } from '🍎/state/defaults.svelte';
	import { listComputers, type Computer } from '🍎/lib/bezhands/client';
	import { chosenPages, offerRows, type OfferRow } from '🍎/lib/site-apps/first-apps';
	import { browserEndpoint } from '🍎/lib/site-apps/frame';
	import { chooseDeskMachine, connection, login, logout } from '🍎/state/connection.svelte';
	import { assistantAddress } from '🍎/lib/assistant/policy';
	import { assistantSettings, browserSettings, firstApps, registry, saveSite } from '🍎/state/registry.svelte';

	let copyMessage = $state('');

	async function copySetup() {
		const link = currentSetupLink();
		if (!link) {
			copyMessage = 'Сначала сохраните адрес BezHands.';
			return;
		}
		try {
			await navigator.clipboard.writeText(link);
			copyMessage = 'Ссылка скопирована.';
		} catch {
			copyMessage = 'Не удалось скопировать ссылку.';
		}
	}

	let assistant = $state('');
	let assistantMessage = $state('');
	$effect(() => { assistant = assistantSettings.address; });

	function saveAssistant(event: SubmitEvent) {
		event.preventDefault();
		const raw = assistant.trim();
		const endpoint = assistantAddress(raw);
		if (raw && !endpoint) {
			assistantMessage = 'Укажите адрес скрипта с названием проекта.';
			return;
		}
		assistantSettings.address = endpoint?.address ?? '';
		assistantMessage = endpoint ? 'Адрес сохранён.' : 'Адрес убран.';
	}

	let address = $state('');
	let message = $state('');
	let notice = $state('');
	let machines = $state<Computer[]>([]);
	let loadError = $state('');
	let rows = $state<OfferRow[]>([]);
	$effect(() => { address = browserSettings.url; });
	// The offer is ready once BezHands has said what it knows.
	$effect(() => { rows = offerRows(firstApps.known); });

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

	function install(event: SubmitEvent) {
		event.preventDefault();
		const { pages, missing } = chosenPages(rows, registry.sites);
		if (missing.length) {
			notice = `Проверьте адреса: ${missing.join(', ')}.`;
			return;
		}
		for (const page of pages) saveSite(page, 'local');
		notice = pages.length ? 'Приложения поставлены в Dock.' : '';
		firstApps.done = true;
	}
</script>

<div class="settings">
	<HubAddress />
	<div class="copy">
		<button type="button" onclick={copySetup}>Скопировать ссылку для другого устройства</button>
		{#if copyMessage}<p role="status">{copyMessage}</p>{/if}
	</div>
	{#if notice}<p role="status">{notice}</p>{/if}

	{#if !firstApps.done && connection.status === 'ready'}
		<form class="offer" aria-label="Первые приложения" onsubmit={install}>
			<h2>Первые приложения</h2>
			<p>Поставьте на стол. Где адреса нет, введите свой.</p>
			{#each rows as row (row.key)}
				<div class="app">
					<label class="pick">
						<input type="checkbox" bind:checked={row.picked} />
						{row.title}
					</label>
					<input type="url" bind:value={row.address} placeholder="Адрес" autocomplete="off"
						aria-label={'Адрес: ' + row.title} disabled={!row.picked} />
				</div>
			{/each}
			<div class="row">
				<button>Поставить</button>
				<button type="button" onclick={() => (firstApps.done = true)}>Позже</button>
			</div>
		</form>
	{/if}

	<form onsubmit={save}>
		<label for="browser-address">Адрес браузера</label>
		<div class="row">
			<input id="browser-address" bind:value={address} oninput={() => (message = '')} type="url" autocomplete="off" />
			<button>Сохранить</button>
		</div>
		{#if message}<p role="status">{message}</p>{/if}
	</form>

	<form onsubmit={saveAssistant}>
		<label for="assistant-address">Адрес помощника</label>
		<div class="row">
			<input id="assistant-address" bind:value={assistant} oninput={() => (assistantMessage = '')}
				type="url" autocomplete="off" spellcheck="false" />
			<button>Сохранить</button>
		</div>
		<details><summary>Подробнее</summary><p>Адрес скрипта с <code>?project=…</code>. Укажите только доверенный адрес.</p></details>
		{#if assistantMessage}<p role="status">{assistantMessage}</p>{/if}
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
			<button onclick={login} disabled={connection.busy}>Войти</button>
		{/if}
		{#if connection.status !== 'signed_out' && connection.message}<p role="status">{connection.message}</p>{/if}
	</section>
</div>

<style>
	.settings { display: grid; align-content: start; gap: 18px; padding: 14px; }
	form, section, .copy { display: grid; gap: 7px; justify-items: start; }
	section { padding-top: 12px; border-top: 1px solid var(--window-line); }
	.offer { width: 100%; padding-bottom: 12px; border-bottom: 1px solid var(--window-line); }
	h2, label { font-size: .95rem; font-weight: 600; }
	p { font-size: .85rem; }
	.row { display: flex; width: 100%; gap: 6px; }
	.app { display: flex; align-items: center; width: 100%; gap: 8px; }
	.pick { display: flex; align-items: center; gap: 5px; min-width: 7.2em; }
	.app input[type='url'] { flex: 1; }
	input, select, button { color: var(--system-color-dark); background: var(--window-surface); color-scheme: light; min-height: 34px; min-width: 0; border: 1px solid var(--window-line); border-radius: 6px; padding: 4px 8px; }
	input { flex: 1; }
	input[type='checkbox'] { min-height: 0; flex: none; width: 15px; height: 15px; margin: 0; padding: 0; }
	button { background: var(--window-bar); cursor: pointer; }
	:global(body.dark) input, :global(body.dark) select { color-scheme: dark; }
</style>
