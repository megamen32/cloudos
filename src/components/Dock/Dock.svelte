<script lang="ts">
	import { openWindow } from '🍎/state/apps.svelte';
	import { registry, screenSelection } from '🍎/state/registry.svelte';
	import DockItem from './DockItem.svelte';

	let editing = $state(false);
</script>

<nav class="dock-container" aria-label="Приложения">
	<div class="dock">
		{#each registry.order as appId, index (appId)}
			<DockItem {appId} {editing} left={index > 0} right={index < registry.order.length - 1} />
		{/each}
		{#if screenSelection.machine}<DockItem appId="screen" editing={false} left={false} right={false} />{/if}
	</div>
	<div class="commands">
		<button type="button" class="add" onclick={() => openWindow('browser')} aria-label="Добавить сайт">
			<svg aria-hidden="true" viewBox="0 0 32 32" width="32" height="32"><rect x="1" y="1" width="30" height="30" rx="8" fill="#087e82"/><path d="M9 16h14M16 9v14" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>
			<span>Сайт</span>
		</button>
		<button type="button" class="order" aria-label="Порядок Dock" aria-pressed={editing} onclick={() => (editing = !editing)}>
			<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"><path d="M4 8h16m-4-4 4 4-4 4M20 16H4m4-4-4 4 4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
		</button>
	</div>
</nav>

<style>
	.dock-container { min-width: 0; padding: 8px; display: flex; justify-content: center; gap: 4px; }
	.dock {
		display: flex;
		align-items: flex-end;
		gap: 4px;
		min-width: 0;
		overflow-x: auto;
		scrollbar-width: thin;
		overscroll-behavior-inline: contain;
		padding: 4px 6px;
		border-radius: 18px;
		background: hsla(var(--system-color-light-hsl), .53);
		color: var(--system-color-dark);
		backdrop-filter: blur(12px);
		box-shadow: 0 0 0 1px hsla(var(--system-color-dark-hsl), .15), 0 8px 24px #0003;
	}
	.commands { display: flex; align-items: end; gap: 2px; flex: none; padding: 4px; border-radius: 12px; background: var(--system-color-light); }
	.commands button { min-width: 32px; min-height: 34px; display: grid; justify-items: center; cursor: pointer; border-radius: 6px; }
	.add { font-size: 11px; gap: 2px; }
	.order[aria-pressed='true'] { background: hsla(var(--system-color-primary-hsl), .25); }
	@media (max-width: 760px) {
		.dock-container { padding: 4px 6px max(4px, env(safe-area-inset-bottom)); }
		.dock { width: 100%; border-radius: 12px; }
	}
</style>
