<script lang="ts">
	import CloudIcon from '~icons/mdi/cloud';
	import { apps_config } from '🍎/configs/apps/apps-config.ts';
	import { apps } from '🍎/state/apps.svelte.ts';

	const title = $derived(apps.open[apps.active] ? apps_config[apps.active].title : 'Cloud OS');
</script>

<div class="container">
	<CloudIcon />
	<b>{title}</b>
</div>

<style>
	.container {
		height: 100%;

		display: flex;
		align-items: center;
		gap: 0.9rem;

		padding: 0 1.2rem;
	}

	b {
		font-weight: 600;
	}
</style>
