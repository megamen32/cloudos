<script lang="ts">
	import { listComputers, type Computer } from '🍎/lib/bezhands/client.ts';
	import { chooseDeskMachine, connection, login, logout } from '🍎/state/connection.svelte.ts';

	let computers = $state<Computer[]>([]);
	let error = $state('');
	let loading = $state(false);

	async function load() {
		loading = true;
		error = '';
		try {
			computers = await listComputers();
		} catch (e) {
			error = e instanceof Error ? e.message : String(e);
		} finally {
			loading = false;
		}
	}

	$effect(() => {
		if (connection.status === 'ready') void load();
	});

	function seen(computer: Computer): string {
		if (typeof computer.last_seen === 'number' && computer.last_seen > 0) {
			return new Date(computer.last_seen * 1000).toLocaleTimeString();
		}
		if (typeof computer.last_seen === 'string' && computer.last_seen) return computer.last_seen;
		return '—';
	}

	const online = $derived(computers.filter((c) => c.online).length);
</script>

<section class="computers">
	<header class="titlebar app-window-drag-handle">
		<h1>Компьютеры</h1>
		{#if connection.status === 'ready'}
			<span class="count">{computers.length} всего · {online} в сети</span>
			<button class="link" onclick={logout}>Выйти</button>
		{/if}
	</header>

	<div class="body">
		{#if connection.status === 'update'}
			<div class="card">
				<p>{connection.message}</p>
			</div>
		{:else if connection.status === 'signed_out'}
			<div class="card">
				<p>Войдите в BezHands, чтобы видеть свои компьютеры.</p>
				{#if connection.message}<p class="error">{connection.message}</p>{/if}
				<button class="primary" onclick={login}>Войти</button>
				<p class="fine">Права и отзыв подключения — в панели BezHands.</p>
			</div>
		{:else if loading && computers.length === 0}
			<p class="hint">Загрузка…</p>
		{:else if error}
			<p class="hint error">{error}</p>
		{:else if computers.length === 0}
			<p class="hint">Компьютеров пока нет.</p>
		{:else}
			{#if connection.desk_message}<p class="hint error">{connection.desk_message}</p>{/if}
			{#if !connection.desk_machine}<p class="hint">Выберите, где хранить стол: так телефон и компьютер увидят один стол.</p>{/if}
			{#each computers as computer (computer.id)}
				<article class="computer" class:offline={!computer.online}>
					<div class="row-1">
						<span class="dot" class:on={computer.online}></span>
						<span class="name">{computer.name}</span>
						{#if connection.desk_machine === computer.id}
							<span class="desk">Стол здесь</span>
						{:else}
							<button class="link" disabled={!computer.online} onclick={() => chooseDeskMachine(computer.id)}>
								Хранить стол здесь
							</button>
						{/if}
					</div>
					<div class="row-3">
						<span class="seen">был в сети {seen(computer)}</span>
					</div>
				</article>
			{/each}
		{/if}
	</div>
</section>

<style>
	.computers {
		height: 100%;
		display: grid;
		grid-template-rows: auto 1fr;

		background-color: hsla(0, 0%, 100%, 0.86);
		backdrop-filter: blur(12px);
		border-radius: inherit;
		color: #1d1d1f;
		font-size: 0.8rem;
		overflow: hidden;
	}

	.titlebar {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		padding: 0.45rem 0.9rem;
		background-color: hsla(0, 0%, 92%, 0.7);
		border-bottom: 0.2px solid #0002;
	}
	.titlebar h1 {
		margin: 0;
		font-size: 0.9rem;
		font-weight: 600;
	}
	.count {
		color: #6e6e73;
		font-size: 0.7rem;
	}

	.body {
		overflow-y: auto;
		padding: 0.6rem 0.9rem;
		display: grid;
		gap: 0.5rem;
		align-content: start;
		scrollbar-width: thin;
	}

	.hint {
		color: #6e6e73;
		text-align: center;
		margin-top: 2rem;
	}
	.hint.error {
		color: #d70015;
	}

	.computer {
		background-color: hsla(0, 0%, 100%, 0.75);
		border: 0.2px solid #0002;
		border-radius: 0.55rem;
		padding: 0.45rem 0.6rem;
	}
	.computer.offline {
		opacity: 0.55;
	}

	.row-1 {
		display: flex;
		align-items: center;
		gap: 0.45rem;
	}
	.name {
		font-weight: 600;
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.dot {
		width: 0.55rem;
		height: 0.55rem;
		border-radius: 50%;
		background-color: #98989d;
		flex: none;
	}
	.dot.on {
		background-color: #30d158;
	}


	.row-3 {
		display: flex;
		align-items: center;
		gap: 0.35rem;
		margin-top: 0.3rem;
		flex-wrap: wrap;
	}
	.seen {
		color: #98989d;
		font-size: 0.62rem;
		margin-left: auto;
	}


	.card {
		margin: 2rem auto 0;
		max-width: 22rem;
		text-align: center;
		display: grid;
		gap: 0.6rem;
	}
	.card p {
		margin: 0;
	}
	.error {
		color: #d70015;
	}
	.fine {
		color: #6e6e73;
		font-size: 0.7rem;
	}
	.primary {
		justify-self: center;
		padding: 0.4rem 1.4rem;
		border-radius: 0.5rem;
		background-color: var(--system-color-primary);
		color: var(--system-color-primary-contrast);
		font-weight: 600;
	}
	.link {
		color: var(--system-color-primary);
		font-size: 0.7rem;
	}
	.link:disabled {
		opacity: 0.5;
	}
	.desk {
		font-size: 0.68rem;
		color: #1e8e3e;
		font-weight: 600;
	}

	:global(body.dark) .computers {
		background-color: hsla(240, 6%, 14%, 0.9);
		color: #f5f5f7;
	}
	:global(body.dark) .titlebar {
		background-color: hsla(240, 4%, 20%, 0.8);
		border-bottom-color: #fff2;
	}
	:global(body.dark) .computer {
		background-color: hsla(240, 4%, 22%, 0.8);
		border-color: #fff2;
	}
	:global(body.dark) .count,
	:global(body.dark) .hint,
	:global(body.dark) .fine {
		color: #a1a1a6;
	}
	:global(body.dark) .desk {
		color: #30d158;
	}
</style>
