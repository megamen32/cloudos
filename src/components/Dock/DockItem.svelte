<script lang="ts">
	import { getApp, registry, reorderDock } from '🍎/state/registry.svelte';
	import { asset } from '🍎/lib/assets';
	import { deleteSiteWindow, desktop, openWindow, workspace, type AppID } from '🍎/state/apps.svelte';
	import { preferences } from '🍎/state/preferences.svelte';

	const { appId, editing, left, right }: { appId: AppID; editing: boolean; left: boolean; right: boolean } = $props();
	const app = $derived(getApp(appId));
	const title = $derived(app?.title ?? '');
	const fallback = asset('app-icons/site.svg');
	let failedIcon = $state('');
	const status = $derived(workspace.layout.windows[appId]?.status);
	const running = $derived(status === 'open' || status === 'minimized');
</script>

<div class="item">
	<button
		type="button"
		class="launch"
		class:running
		class:animate={!preferences.reduced_motion && desktop.gesture === null}
		onclick={() => openWindow(appId)}
		aria-label={status === 'minimized' ? 'Вернуть: ' + title : title}
		{title}
	>
		<img src={failedIcon === app?.icon ? fallback : app?.icon} alt="" draggable="false" referrerpolicy="no-referrer" onerror={() => (failedIcon = app?.icon ?? '')} />
		<span>{title}</span>
	</button>
	{#if editing}
		<div class="edit" role="group" aria-label={title}>
			<button type="button" aria-label={'Левее: ' + title} disabled={!left} onclick={() => reorderDock(appId, -1)}>‹</button>
			<button type="button" aria-label={'Правее: ' + title} disabled={!right} onclick={() => reorderDock(appId, 1)}>›</button>
			{#if registry.sites[appId]}
				<button type="button" aria-label={'Убрать: ' + title} onclick={() => deleteSiteWindow(appId)}>×</button>
			{/if}
		</div>
	{/if}
</div>

<style>
	.item { display: grid; justify-items: center; flex: 0 0 60px; min-width: 0; }
	.launch {
		display: flex;
		position: relative;
		width: 100%;
		height: 62px;
		flex-direction: column;
		justify-content: center;
		padding: 2px 0 7px;
		border-radius: 8px;
		cursor: pointer;
	}
	img { width: 50px; height: 50px; object-fit: contain; }
	.launch::after {
		content: '';
		position: absolute;
		bottom: 2px;
		width: 4px;
		height: 4px;
		border-radius: 50%;
		background: currentColor;
		opacity: 0;
	}
	.launch.running::after { opacity: 1; }
	.edit { display: flex; }
	.edit button { width: 21px; height: 27px; border-radius: 4px; cursor: pointer; }
	.edit button:disabled { opacity: .4; }
	@media (min-width: 761px) {
		.launch.animate img { transition: transform 160ms ease; transform-origin: bottom; }
		.launch.animate:hover img, .launch.animate:focus-visible img { transform: scale(1.09); }
		span { display: none; }
	}
	@media (max-width: 760px) {
		.item { flex-basis: 67px; }
		.launch { height: 61px; gap: 2px; }
		img { width: 34px; height: 34px; }
		span { max-width: 100%; font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	}
</style>
