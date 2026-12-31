<script lang="ts">
	import { openWindow } from '🍎/state/apps.svelte';
	import { registry, reorderDock } from '🍎/state/registry.svelte';
	import DockItem from './DockItem.svelte';
</script>

<nav class="dock-container" aria-label="Приложения">
	<div class="dock">
		<div class="apps" role="list" ondragover={(event) => event.preventDefault()} ondrop={(event) => {
			event.preventDefault();
			const source = event.dataTransfer?.getData('text/cloudos-app');
			const target = (event.target as HTMLElement).closest('[data-dock-app]')?.getAttribute('data-dock-app');
			if (!source || !target || source === target) return;
			const from = registry.order.indexOf(source as typeof registry.order[number]);
			const to = registry.order.indexOf(target as typeof registry.order[number]);
			if (from < 0 || to < 0) return;
			while (registry.order.indexOf(source as typeof registry.order[number]) < to) reorderDock(source as typeof registry.order[number], 1);
			while (registry.order.indexOf(source as typeof registry.order[number]) > to) reorderDock(source as typeof registry.order[number], -1);
		}}>
			{#each registry.order as appId (appId)}
				<DockItem {appId} />
			{/each}
		</div>
		<span class="divider" aria-hidden="true"></span>
		<button type="button" class="add" onclick={() => openWindow('browser')} aria-label="Добавить сайт">
			<svg aria-hidden="true" viewBox="0 0 32 32" width="32" height="32"><rect x="1" y="1" width="30" height="30" rx="8" fill="#087e82"/><path d="M9 16h14M16 9v14" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/></svg>
			<span>Добавить</span>
		</button>
	</div>
</nav>

<style>
	.dock-container { min-width: 0; padding: 8px; display: flex; justify-content: center; }
	.dock { display: flex; align-items: flex-end; gap: 7px; width: max-content; max-width: 100%; min-width: 0; padding: 5px 8px; border-radius: 18px; background: hsla(var(--system-color-light-hsl), .68); color: var(--system-color-dark); backdrop-filter: blur(16px); box-shadow: 0 0 0 1px hsla(var(--system-color-dark-hsl), .15), 0 8px 24px #0003; }
	.apps { display: flex; flex: 0 1 auto; align-items: flex-end; gap: 4px; min-width: 0; overflow-x: auto; scrollbar-width: none; padding: 0 2px 3px; overscroll-behavior-inline: contain; }
	.apps::-webkit-scrollbar { display: none; }
	.apps :global([data-dock-app]) { flex: 0 0 auto; }
	.divider { align-self: stretch; width: 1px; min-height: 48px; margin: 0 2px; background: hsla(var(--system-color-dark-hsl), .22); }
	/* A width, not a flex-basis: WebKit leaves the basis out of the Dock's max-content. */
	.add { flex: none; width: 66px; display: grid; justify-items: center; align-content: end; gap: 1px; min-height: 62px; padding: 3px 0 9px; border-radius: 8px; font-size: 11px; cursor: pointer; }
	@media (max-width: 760px) { .dock-container { padding: 4px 6px max(4px, env(safe-area-inset-bottom)); } .dock { width: 100%; border-radius: 12px; gap: 5px; } .apps { flex: 1 1 auto; } .add { width: 62px; } }
</style>
