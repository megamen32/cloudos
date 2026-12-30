<script lang="ts">
	import { click_outside, focus_outside } from '🍎/actions';
	import { listComputers, type Computer } from '🍎/lib/bezhands/client';
	import { machinesLabel } from '🍎/lib/bezhands/mcp';
	import { desktop, openBezHands, openScreen } from '🍎/state/apps.svelte';

	let open = $state(false);
	let machines = $state<Computer[] | null>(null);
	let problem = $state('');
	let refresh = $state(0);
	let trigger: HTMLButtonElement;
	const label = $derived(machines ? machinesLabel(machines.filter((m) => m.online).length, desktop.compact) : 'Машины');

	$effect(() => {
		void refresh;
		let live = true;
		problem = '';
		void listComputers().then((items) => {
			if (live) machines = items;
		}).catch((error: unknown) => {
			if (live) {
				machines = null;
				problem = error instanceof Error ? error.message : 'Не загрузился список машин.';
			}
		});
		return () => { live = false; };
	});

	function close() { open = false; }
	function toggle() {
		open = !open;
		if (open) refresh++;
	}
	function escape(event: KeyboardEvent) {
		if (!open || event.key !== 'Escape') return;
		close();
		trigger.focus();
		event.stopPropagation();
	}
</script>

<svelte:window onkeydown={escape} />

<div class="machines" use:click_outside={close} use:focus_outside={close}>
	<button class="trigger" type="button" aria-expanded={open} aria-controls="machines-menu"
		bind:this={trigger} onclick={toggle}>{label}</button>
	{#if open}
		<div id="machines-menu" class="panel">
			{#if problem}
				<p role="status">{problem}</p>
			{:else if !machines}
				<p role="status">Ищем машины…</p>
			{:else if machines.length}
				<ul aria-label="Список машин">
					{#each machines as machine (machine.id)}
						<li>
							<span>{machine.name}</span>
							{#if machine.online}
								<button type="button" aria-label={'Экран: ' + machine.name} onclick={() => { close(); openScreen(machine); }}>Экран</button>
							{:else}
								<small>Не на связи</small>
							{/if}
						</li>
					{/each}
				</ul>
			{:else}
				<p>Нет машин.</p>
			{/if}
			<button class="settings" type="button" onclick={() => { close(); openBezHands(); }}>Открыть BezHands</button>
		</div>
	{/if}
</div>

<style>
	.machines { position: relative; }
	button { cursor: pointer; border-radius: 6px; }
	button:hover, button[aria-expanded='true'] { background: hsla(var(--system-color-dark-hsl), .1); }
	.trigger { min-height: 27px; padding: 0 9px; white-space: nowrap; }
	.panel {
		position: absolute;
		top: calc(100% + 5px);
		right: 0;
		width: min(320px, calc(100vw - 32px));
		max-height: 70dvh;
		overflow: auto;
		background: var(--system-color-light);
		padding: 6px;
		border-radius: 9px;
		box-shadow: 0 0 0 1px hsla(var(--system-color-dark-hsl), .14), 0 9px 26px #0004;
	}
	.panel p { padding: 7px; }
	li { display: flex; justify-content: space-between; gap: 8px; align-items: center; padding: 3px 4px; }
	li span { min-width: 0; overflow-wrap: anywhere; }
	li small { white-space: nowrap; opacity: .8; }
	.panel button { padding: 6px 8px; min-height: 34px; }
	.settings { margin-top: 3px; width: 100%; justify-content: start; }
</style>
