<script lang="ts">
	import { apps_config } from '🍎/configs/apps/apps-config';
	import { asset } from '🍎/lib/assets';
	import { desktop, openWindow, workspace } from '🍎/state/apps.svelte';
	import type { AppID } from '🍎/state/apps.svelte';
	import { preferences } from '🍎/state/preferences.svelte';

	const { appId }: { appId: AppID } = $props();
	const title = $derived(apps_config[appId].title);
	const status = $derived(workspace.layout.windows[appId]?.status);
	const running = $derived(status === 'open' || status === 'minimized');
</script>

<button
	type="button"
	class:running
	class:animate={!preferences.reduced_motion && desktop.gesture === null}
	onclick={() => openWindow(appId)}
	aria-label={status === 'minimized' ? `Вернуть: ${title}` : title}
>
	<img src={asset(`app-icons/${appId}.svg`)} alt="" draggable="false" />
	<span>{title}</span>
</button>

<style>
	button {
		display: flex;
		position: relative;
		flex: 0 0 60px;
		height: 62px;
		flex-direction: column;
		justify-content: center;
		padding: 2px 0 7px;
		border-radius: 8px;
		cursor: pointer;
	}
	img { width: 50px; height: 50px; }
	button::after {
		content: '';
		position: absolute;
		bottom: 2px;
		width: 4px;
		height: 4px;
		border-radius: 50%;
		background: currentColor;
		opacity: 0;
	}
	button.running::after { opacity: 1; }
	@media (min-width: 761px) {
		button.animate img { transition: transform 160ms ease; transform-origin: bottom; }
		button.animate:hover img, button.animate:focus-visible img { transform: scale(1.18); }
		span {
			display: none;
			position: absolute;
			bottom: calc(100% + 10px);
			white-space: nowrap;
			padding: 4px 8px;
			border-radius: 6px;
			color: var(--system-color-dark);
			background: var(--system-color-light);
			box-shadow: 0 1px 8px #0003;
			font-size: 13px;
			pointer-events: none;
		}
		button:hover span, button:focus-visible span { display: block; }
	}
	@media (max-width: 760px) {
		button { height: 61px; flex-basis: 67px; gap: 2px; color: var(--system-color-dark); }
		img { width: 34px; height: 34px; }
		span { max-width: 100%; font-size: 11px; white-space: nowrap; }
	}
</style>
