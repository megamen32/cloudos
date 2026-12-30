<script lang="ts">
	import { appIds } from '🍎/state/apps.svelte';
	import DockItem from './DockItem.svelte';
</script>

<nav class="dock-container" aria-label="Приложения">
	<div class="dock">
		{#each appIds as appId (appId)}
			<DockItem {appId} />
		{/each}
	</div>
</nav>

<style>
	.dock-container {
		min-width: 0;
		padding: 8px;
		display: flex;
		justify-content: center;
	}
	.dock {
		display: flex;
		align-items: flex-end;
		gap: 4px;
		max-width: 100%;
		padding: 4px 6px;
		border-radius: 18px;
		background: hsla(var(--system-color-light-hsl), 0.53);
		color: var(--system-color-dark);
		backdrop-filter: blur(12px);
		box-shadow: 0 0 0 1px hsla(var(--system-color-dark-hsl), 0.15), 0 8px 24px #0003;
	}
	@media (max-width: 760px) {
		.dock-container { padding: 4px 6px max(4px, env(safe-area-inset-bottom)); }
		.dock {
			width: 100%;
			overflow-x: auto;
			overscroll-behavior-inline: contain;
			scrollbar-width: thin;
			border-radius: 12px;
		}
	}
</style>
