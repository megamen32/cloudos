<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Terminal } from '@xterm/xterm';
	import { FitAddon } from '@xterm/addon-fit';
	import '@xterm/xterm/css/xterm.css';

	import { asset } from '🍎/lib/assets.ts';
	import { listComputers, type Computer } from '🍎/lib/bezhands/client.ts';
	import { recall } from '🍎/lib/terminal/command.ts';
	import { refresh, sessionFor, stop, submit, view } from '🍎/lib/terminal/session.svelte.ts';
	import { connection, login } from '🍎/state/connection.svelte.ts';
	import { preferences } from '🍎/state/preferences.svelte.ts';

	const { page }: { page?: string } = $props();

	let computers = $state<Computer[]>([]);
	let listing = $state(false);
	let listError = $state('');
	let surface = $state<HTMLElement>();
	let field = $state<HTMLInputElement>();
	let draft = $state('');
	let cursor = $state<number | null>(null);
	let savedDraft = '';
	const selected = $derived(computers.find(({ id }) => id === view.selected));
	const session = $derived(selected ? sessionFor(selected.id) : null);

	async function loadComputers() {
		if (listing) return;
		listing = true;
		listError = '';
		try {
			const rows = await listComputers();
			if (connection.status !== 'ready') return;
			computers = rows;
			if (!rows.some(({ id }) => id === view.selected)) {
				const first = rows.find(({ online }) => online) ?? rows[0];
				view.selected = first?.id ?? '';
			}
			for (const { id } of rows) void refresh(id);
		} catch (error) {
			listError = error instanceof Error ? error.message : 'Не удалось найти компьютеры.';
		} finally {
			listing = false;
		}
	}

	$effect(() => {
		if (connection.status === 'ready') untrack(() => void loadComputers());
	});

	onMount(() => {
		const timer = setInterval(() => {
			if (connection.status === 'ready') {
				for (const { id } of computers) void refresh(id);
			}
		}, 900);
		return () => clearInterval(timer);
	});

	$effect(() => {
		const host = surface;
		if (!host) return;
		const terminal = new Terminal({
			convertEol: true,
			disableStdin: true,
			fontFamily: 'ui-monospace, monospace',
			fontSize: 14,
			scrollback: 1000,
		});
		const fit = new FitAddon();
		terminal.loadAddon(fit);
		terminal.open(host);
		const observer = new ResizeObserver(() => {
			if (host.clientWidth && host.clientHeight) fit.fit();
		});
		observer.observe(host);
		let end = 0;
		$effect(() => {
			const log = session?.log ?? '';
			const offset = session?.offset ?? 0;
			if (end < offset) {
				terminal.reset();
				end = offset;
			}
			terminal.write(log.slice(end - offset));
			end = offset + log.length;
		});
		$effect(() => {
			terminal.options.theme = preferences.theme.scheme === 'dark'
				? { background: '#17151c', foreground: '#f1ecf4', selectionBackground: '#695687' }
				: { background: '#faf8fc', foreground: '#251d2c', selectionBackground: '#d9c7ee' };
		});
		return () => {
			observer.disconnect();
			terminal.dispose();
		};
	});

	function select(id: string) {
		view.selected = id;
		draft = '';
		cursor = null;
	}

	function send(event: SubmitEvent) {
		event.preventDefault();
		if (!selected?.online || session?.running || !draft.trim()) return;
		field?.focus();
		void submit(selected.id, draft);
		draft = '';
		cursor = null;
	}

	function keys(event: KeyboardEvent) {
		if (!selected || !session) return;
		if (event.ctrlKey && !event.altKey && !event.metaKey && event.key.toLowerCase() === 'c' && session.running) {
			event.preventDefault();
			if (!session.running.stopping) void stop(selected.id);
		} else if (event.target === field && !session.running && !event.isComposing
			&& (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
			event.preventDefault();
			if (cursor === null) savedDraft = draft;
			const value = recall(session.history, cursor, savedDraft, event.key === 'ArrowUp' ? -1 : 1);
			draft = value.text;
			cursor = value.cursor;
		}
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section class="terminal" aria-label="Терминал" onkeydowncapture={keys}>
	<div class="bar">
		{#if connection.status === 'ready'}
			<span class="machine-label">Машина</span>
			<nav id="terminal-machine" aria-label="Машина">
				{#each computers as computer (computer.id)}
					<button type="button" aria-pressed={computer.id === view.selected} onclick={() => select(computer.id)}>
						{computer.name}{computer.online ? '' : ' · не в сети'}
					</button>
				{/each}
			</nav>
			<button class="tool" aria-label="Обновить список" title="Обновить список" disabled={listing} onclick={loadComputers}>↻</button>
		{/if}
		<a class="tool" href={page ?? asset('')}>{page ? 'Открыть отдельно' : 'На стол'}</a>
	</div>
	{#if connection.status === 'ready' && selected}
		{#key selected.id}
			<div class="output" aria-label="Вывод команды" bind:this={surface}></div>
		{/key}
		{#if session?.error || session?.readError || listError}
			<p class="notice" role="status">{session?.error || session?.readError || listError}</p>
		{/if}
		{#if session?.running}
			<p class="notice" role="status">{session.waiting ? 'Нужно подтверждение в BezHands.' :
				session.running.stopping ? 'Останавливаем…' : 'Команда выполняется…'}</p>
		{/if}
		<form onsubmit={send}>
			<label class="command-label" for="terminal-command">Команда</label>
			<span class="prompt" title={session?.cwd || '~'}>{session?.cwd || '~'} $</span>
			<input
				id="terminal-command"
				aria-label="Команда"
				autocomplete="off"
				autocapitalize="off"
				spellcheck="false"
				placeholder={selected.online ? 'Введите команду' : 'Компьютер не в сети'}
				readonly={!selected.online || !!session?.running}
				bind:value={draft}
				bind:this={field}
				oninput={() => { cursor = null; }}
			/>
			{#if session?.running}
				{#if !session.running.receipt}
					<button type="button" disabled={session.running.submitting} onclick={() => submit(selected.id, session.running.command)}>Повторить отправку</button>
				{:else}
					<button type="button" disabled={session.running.stopping} onclick={() => stop(selected.id)}>Стоп</button>
				{/if}
			{:else}
				<button type="submit" disabled={!selected.online || !draft.trim()}>Ввод</button>
			{/if}
		</form>
	{:else}
		<div class="empty">
			{#if connection.status === 'ready'}
				<p role="status">{listError || (listing ? 'Ищем компьютеры…' : 'Нет компьютеров.')}</p>
			{:else}
				<p role="status">{connection.status === 'signed_out' ? 'Войдите, чтобы выбрать машину и выполнять команды.' : connection.message || 'Подключитесь к службе команд.'}</p>
				{#if connection.status === 'signed_out'}
					<button type="button" onclick={login}>Войти</button>
				{/if}
			{/if}
		</div>
	{/if}
</section>

<style>
	.terminal {
		display: flex;
		flex-direction: column;
		height: 100%;
		height: min(100%, 100dvh);
		min-height: 0;
		color: #251d2c;
		background: #faf8fc;
		--bar: #ede7f2;
		--line: #ded3e4;
		--prompt: #225d40;
	}
	:global(body.dark) .terminal {
		color: #f1ecf4;
		background: #17151c;
		--bar: #24212b;
		--line: #433b4a;
		--prompt: #94e5b3;
	}
	.bar { display: flex; align-items: center; padding: 4px; gap: 4px; background: var(--bar); color: inherit; }
	.machine-label, .command-label { flex: none; font-size: 13px; font-weight: 600; color: inherit; }
	.command-label { padding-left: 2px; }
	nav { flex: 1; display: flex; min-width: 0; gap: 2px; overflow-x: auto; }
	button, .tool { min-height: 34px; padding: 0 10px; white-space: nowrap; border-radius: 6px; cursor: pointer; }
	nav button[aria-pressed='true'], button:hover, .tool:hover { background: var(--line); }
	button:disabled { opacity: .55; cursor: default; }
	.tool { flex: none; margin-left: auto; display: inline-flex; align-items: center; color: inherit; text-decoration: none; }
	.output { flex: 1; min-height: 0; min-width: 0; margin: 8px; overflow: hidden; }
	.notice { margin: 0; padding: 4px 8px; font-size: 13px; overflow-wrap: anywhere; }
	form { display: flex; align-items: center; gap: 6px; border-top: 1px solid var(--line); padding: 4px 6px; }
	input, .prompt { font: 16px ui-monospace, monospace; }
	input { flex: 1; min-width: 0; height: 40px; padding: 0 4px; border: 0; color: inherit; background: transparent; cursor: text; }
	.prompt { color: var(--prompt); max-width: 28%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	form button, .empty button { background: var(--bar); }
	.empty { padding: 16px; }
	.empty p { margin: 0 0 8px; }
	@media (max-width: 760px) {
		button, .tool { min-height: 40px; }
		.machine-label, .command-label { font-size: 12px; }
	}
</style>
