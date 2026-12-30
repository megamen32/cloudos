<script lang="ts">
	import { elevation } from '🍎/actions';
	import { wallpapers_config } from '🍎/configs/wallpapers/wallpaper.config.ts';
	import { preferences } from '🍎/state/preferences.svelte.ts';

	const image = $derived(wallpapers_config[preferences.wallpaper][preferences.theme.scheme]);
</script>

<div class="background-cover" style:background-image="url('{image}')" use:elevation={'wallpaper'}></div>

<style>
	.background-cover {
		position: fixed;
		inset: 0;

		transition: background-image 150ms ease-in;

		background-repeat: no-repeat;
		background-size: cover;
		background-position: center bottom;
	}
</style>
