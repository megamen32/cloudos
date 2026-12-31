<script lang="ts">
	import CloudIcon from '~icons/mdi/cloud';
	import { click_outside, focus_outside } from '🍎/actions';
	import { listComputers } from '🍎/lib/bezhands/client';
	import { machinesLabel } from '🍎/lib/bezhands/mcp';
	import { assistantAddress } from '🍎/lib/assistant/policy';
	import Ask from '../Assistant/Ask.svelte';
	import { assistantSettings, getApp } from '🍎/state/registry.svelte';
	import { connection, login } from '🍎/state/connection.svelte';
	import { desktop, openBezHands, runWindowCommand, workspace } from '🍎/state/apps.svelte';
	import type { WindowCommand } from '🍎/state/apps.svelte';
	import { compactPanes } from '../Desktop/Window/layout';

	let open = $state(false);
	let trigger: HTMLButtonElement;
	/** Machines BezHands sees online; null until it answers. */
	let online = $state<number | null>(null);
	const assistant = $derived(assistantAddress(assistantSettings.address));
	const active = $derived(desktop.active);
	const maximized = $derived(active && workspace.layout.windows[active]?.placement === 'maximized');

	function count() {
		let live = true;
		online = null;
		void listComputers().then((items) => {
			if (live) online = items.filter((item) => item.online).length;
		}).catch(() => { if (live) online = null; });
		return () => { live = false; };
	}
	// Counted when signed in and each time the desk is back in view.
	$effect(() => {
		if (connection.status !== 'ready') {
			online = null;
			return;
		}
		let stop = count();
		const pull = () => {
			if (document.visibilityState !== 'visible') return;
			stop();
			stop = count();
		};
		document.addEventListener('visibilitychange', pull);
		return () => {
			stop();
			document.removeEventListener('visibilitychange', pull);
		};
	});
	const commands = [
		{ action: 'left', label: 'Поставить слева', key: 'ArrowLeft', hint: '←' },
		{ action: 'right', label: 'Поставить справа', key: 'ArrowRight', hint: '→' },
		{ action: 'maximized', label: 'Развернуть', key: 'ArrowUp', hint: '↑' },
		{ action: 'floating', label: 'Обычный размер', key: 'ArrowDown', hint: '↓' },
		{ action: 'minimize', label: 'Свернуть', key: 'KeyM', hint: 'M' },
	] satisfies { action: WindowCommand; label: string; key: string; hint: string }[];
	const panes = $derived(compactPanes(workspace.layout, active));
	const canPair = $derived(!!active && !panes.length);
	const items = $derived(desktop.compact ? [
		{ ...commands[2], label: 'На весь экран' },
		commands[4],
	] : commands);

	function close() { open = false; }

	function disabled(action: WindowCommand) {
		if (!active) return true;
		if (action === 'maximized') return desktop.compact ? !panes.length : !!maximized;
		return action === 'floating' && workspace.layout.windows[active]?.placement === 'floating';
	}

	function run(action: WindowCommand, fromMenu = false) {
		if (disabled(action)) return;
		close();
		if (fromMenu) trigger.focus();
		runWindowCommand(active, action);
	}

	function keydown(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			if (open) {
				close();
				trigger.focus();
			} else if (desktop.picker) {
				desktop.picker = null;
			} else return;
			e.preventDefault();
			return;
		}
		if (desktop.compact || e.defaultPrevented || e.isComposing || !e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return;
		const item = items.find(({ key }) => key === e.code);
		if (item && !disabled(item.action)) {
			e.preventDefault();
			run(item.action, open);
		}
	}
</script>

<svelte:window onkeydown={keydown} />

<div class="bar" class:with-pair={canPair}>
	<CloudIcon aria-hidden="true" />
	<b>{getApp(active)?.title ?? 'Cloud OS'}</b>
	<div class="window-menu" use:click_outside={close} use:focus_outside={close}>
		<button type="button" class="trigger" aria-expanded={open} aria-controls="window-menu" onclick={() => (open = !open)} bind:this={trigger}>
			Окно
		</button>
		<div id="window-menu" class="actions" role="group" aria-label="Действия с окном" hidden={!open}>
			{#each items as { action, label, key, hint } (action)}
				<button
					type="button"
					disabled={disabled(action)}
					aria-keyshortcuts={desktop.compact ? undefined : `Alt+Shift+${hint === 'M' ? 'M' : key}`}
					onclick={() => run(action, true)}
				>
					{label}
					{#if !desktop.compact}<kbd aria-hidden="true">Alt ⇧ {hint}</kbd>{/if}
				</button>
			{/each}
		</div>
	</div>
	{#if canPair}
		<button type="button" class="trigger pair" onclick={() => run('left')}>Два окна</button>
	{/if}
	<span class="grow"></span>
	{#if assistant}
		{#key assistant.address}<Ask address={assistant} />{/key}
	{/if}
	{#if connection.status === 'signed_out'}
		<button type="button" class="machines" onclick={login} disabled={connection.busy} title="Войти в BezHands">Войти в BezHands</button>
	{:else}
		<button type="button" class="machines" onclick={openBezHands} title="Открыть BezHands">
			{online === null ? 'BezHands' : machinesLabel(online, desktop.compact)}
		</button>
	{/if}
</div>

<style>
	.bar { height: 100%; display: flex; align-items: center; gap: 0.65rem; padding: 0 0.65rem; min-width: 0; flex: 1 1 auto; }
	.grow { flex: 1 1 auto; }
	.machines { min-height: 27px; padding: 0 9px; border-radius: 6px; white-space: nowrap; }
	.machines:hover { background: hsla(var(--system-color-dark-hsl), 0.1); }
	b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.window-menu { position: relative; }
	button { cursor: pointer; }
	.trigger { min-height: 27px; padding: 0 9px; border-radius: 6px; }
	.trigger:hover, .trigger[aria-expanded='true'] { background: hsla(var(--system-color-dark-hsl), 0.1); }
	.pair { border: 1px solid hsla(var(--system-color-dark-hsl), .28); white-space: nowrap; }
	.actions {
		position: absolute;
		display: grid;
		top: calc(100% + 5px);
		left: 0;
		min-width: 215px;
		max-width: calc(100vw - 8.5rem);
		padding: 5px;
		border-radius: 9px;
		background: var(--system-color-light);
		box-shadow: 0 0 0 1px hsla(var(--system-color-dark-hsl), 0.14), 0 9px 26px #0004;
	}
	.actions[hidden] { display: none; }
	.actions button {
		justify-content: space-between;
		gap: 8px;
		border-radius: 6px;
		padding: 6px 8px;
		min-height: 30px;
		text-align: left;
		white-space: nowrap;
	}
	.actions button:not(:disabled):hover { background: hsla(var(--system-color-primary-hsl), 0.14); }
	.actions button:disabled { opacity: 0.45; cursor: default; }
	kbd { font: inherit; font-size: 0.72rem; opacity: 0.72; }
	@media (max-width: 760px) {
		.bar { gap: 4px; padding-inline: 5px; }
		.bar.with-pair b { display: none; }
		.trigger, .machines { padding-inline: 5px; }
		.actions { left: 0; min-width: 152px; }
	}
</style>
