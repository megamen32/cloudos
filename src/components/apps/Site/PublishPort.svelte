<script lang="ts">
	import { onMount } from 'svelte';
	import { exposePort, listComputers, type Computer } from '🍎/lib/bezhands/client';
	import { exposedURL, portNumber } from '🍎/lib/site-apps/registry';
	import { connection } from '🍎/state/connection.svelte';

	const { initial, path, onopen, oncancel, onsettings }: {
		initial: number | null;
		path: string;
		onopen: (url: string) => void;
		oncancel: () => void;
		onsettings: () => void;
	} = $props();

	let port = $state('');
	let machine = $state('');
	let machines = $state<Computer[]>([]);
	let busy = $state(false);
	let error = $state('');

	onMount(() => {
		port = initial?.toString() ?? '';
		if (connection.status !== 'ready') return;
		busy = true;
		void listComputers().then((items) => {
			machines = items.filter((item) => item.online);
			machine = (machines.find((item) => item.id === connection.desk_machine) ?? machines[0])?.id ?? '';
			if (!machine) error = 'Нет машин на связи.';
		}).catch(() => { error = 'Не удалось получить список машин.'; })
			.finally(() => { busy = false; });
	});

	async function publish(event: SubmitEvent) {
		event.preventDefault();
		const number = portNumber(port);
		if (busy || !machine || !number) return;
		busy = true;
		error = '';
		try {
			const link = exposedURL(await exposePort(machine, number), path);
			if (!link) throw Error();
			onopen(link);
		} catch {
			error = 'Не удалось создать ссылку. Проверьте порт и права доступа.';
		} finally { busy = false; }
	}
</script>

<form class="ports" onsubmit={publish} aria-label="Открыть порт">
	{#if connection.status !== 'ready'}
		<p>Подключите BezHands, чтобы открыть порт.</p>
		<button type="button" onclick={onsettings}>Настройки</button>
	{:else}
		<label>Машина
			<select bind:value={machine} required disabled={busy}>
				{#each machines as item (item.id)}
					<option value={item.id}>{item.name}</option>
				{/each}
			</select>
		</label>
		<label>Порт
			<input bind:value={port} required inputmode="numeric" pattern={'[0-9]{1,5}'} disabled={busy} />
		</label>
		<button disabled={busy || !machine || !portNumber(port)}>{busy ? 'Подождите…' : 'Создать ссылку'}</button>
	{/if}
	<button type="button" disabled={busy} onclick={oncancel}>Отмена</button>
	{#if error}<p role="alert">{error}</p>{/if}
</form>

<style>
	.ports { display: flex; flex-wrap: wrap; align-items: end; gap: .55rem; padding: 10px; }
	label { display: grid; gap: 3px; min-width: 0; font-size: .85rem; }
	input, select, button { min-height: 34px; border: 1px solid var(--window-line); border-radius: 6px; padding: 4px 8px; min-width: 0; }
	input { width: 6rem; }
	select { max-width: 13rem; }
	button { background: var(--window-bar); cursor: pointer; }
	button:disabled { opacity: .6; }
	p { width: 100%; font-size: .9rem; }
</style>
