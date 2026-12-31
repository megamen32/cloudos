<script lang="ts">
	import { onMount } from 'svelte';
	import { getApp, registry, reorderDock } from '🍎/state/registry.svelte';
	import { asset } from '🍎/lib/assets';
	import { deleteSiteWindow, desktop, openWindow, workspace, type AppID } from '🍎/state/apps.svelte';
	import { preferences } from '🍎/state/preferences.svelte';

	const { appId }: { appId: AppID } = $props();
	const app = $derived(getApp(appId));
	const title = $derived(app?.title ?? '');
	const fallback = asset('app-icons/site.svg');
	let failedIcon = $state('');
	let menu = $state(false);
	let hold: ReturnType<typeof setTimeout>;
	let item_el = $state<HTMLDivElement>();

	onMount(() => {
		requestAnimationFrame(() => item_el?.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
	});
	const status = $derived(workspace.layout.windows[appId]?.status);
	const running = $derived(status === 'open' || status === 'minimized');
	function move(offset: -1 | 1) { reorderDock(appId, offset); menu = false; }
	function keyboard(event: KeyboardEvent) {
		if (event.altKey && event.key === 'ArrowLeft') { event.preventDefault(); move(-1); }
		if (event.altKey && event.key === 'ArrowRight') { event.preventDefault(); move(1); }
		if (event.key === 'Escape') menu = false;
	}
	function startHold() { hold = setTimeout(() => menu = true, 550); }
	function cancelHold() { clearTimeout(hold); }
</script>

<div bind:this={item_el} class="item" role="listitem" data-dock-app={appId} draggable="true"
	ondragstart={(event) => event.dataTransfer?.setData('text/cloudos-app', appId)}
	oncontextmenu={(event) => { event.preventDefault(); menu = !menu; }}
	onpointerdown={(event) => { if (event.pointerType === 'touch') startHold(); }}
	onpointerup={cancelHold} onpointercancel={cancelHold} onpointerleave={cancelHold}>
	<button type="button" class="launch" class:running class:animate={!preferences.reduced_motion && desktop.gesture === null}
		onclick={() => openWindow(appId)} onkeydown={keyboard}
		aria-label={status === 'minimized' ? 'Вернуть: ' + title : title} title={title}>
		<img src={failedIcon === app?.icon ? fallback : app?.icon} alt="" draggable="false" referrerpolicy="no-referrer" onerror={() => (failedIcon = app?.icon ?? '')} />
		<span>{title}</span>
	</button>
	{#if menu}
		<div class="reorder" role="group" aria-label={'Порядок: ' + title}>
			<button type="button" aria-label={'Переместить раньше: ' + title} onclick={() => move(-1)}>Раньше</button>
			<button type="button" aria-label={'Переместить позже: ' + title} onclick={() => move(1)}>Позже</button>
			{#if registry.sites[appId]}<button type="button" aria-label={'Убрать: ' + title} onclick={() => deleteSiteWindow(appId)}>×</button>{/if}
		</div>
	{/if}
</div>

<style>
	.item { display: grid; position: relative; justify-items: center; flex: 0 0 max-content; min-width: 60px; }
	.launch { display: flex; position: relative; width: max-content; max-width: 144px; height: 62px; flex-direction: column; align-items: center; justify-content: center; gap: 2px; padding: 3px 4px 9px; border-radius: 8px; cursor: pointer; }
	img { width: 36px; height: 36px; object-fit: contain; }
	span { width: max-content; max-width: 136px; font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.launch::after { content: ''; position: absolute; bottom: 2px; width: 4px; height: 4px; border-radius: 50%; background: currentColor; opacity: 0; }
	.launch.running::after { opacity: 1; }
	.reorder { position: absolute; z-index: 20; bottom: 100%; left: 50%; transform: translateX(-50%); display: flex; padding: 3px; border-radius: 9px; background: var(--window-surface); box-shadow: 0 4px 16px #0004; }
	.reorder button { width: 28px; height: 28px; border-radius: 6px; cursor: pointer; }
	@media (min-width: 761px) { .launch.animate img { transition: transform 160ms ease; transform-origin: bottom; } .launch.animate:hover img, .launch.animate:focus-visible img { transform: scale(1.09); } }
	@media (max-width: 760px) { .item { min-width: 60px; } .launch { height: 61px; } img { width: 34px; height: 34px; } }
</style>
