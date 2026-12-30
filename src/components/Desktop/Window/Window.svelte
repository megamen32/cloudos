<script lang="ts">
	import { onDestroy } from 'svelte';
	import { getApp, registry, screenSelection } from '🍎/state/registry.svelte';
	import { MODES, modeOf } from '🍎/lib/site-apps/registry';
	import type { FrameState } from '🍎/lib/site-apps/frame';
	import {
		desktop, dispatch, hideWindow, placeWindow, workspace,
	} from '🍎/state/apps.svelte';
	import type { AppID } from '🍎/state/apps.svelte';
	import SiteWindow from '../../apps/Site/SiteWindow.svelte';
	import Settings from '../../apps/Settings/Settings.svelte';
	import Screen from '../../apps/Screen/Screen.svelte';
	import { connection } from '🍎/state/connection.svelte';
	import TrafficLights from './TrafficLights.svelte';
	import { fitRect, initialRect, moveRect, placedRect, rectStyle, resizeRect, snapAt } from './geometry';
	import type { Edge, Point, Rect } from './geometry';

	const { appId, area, z, hidden, inPane }: { appId: AppID; area: HTMLElement; z: number; hidden: boolean; inPane: boolean } = $props();
	const app = $derived(getApp(appId));
	const title = $derived(app?.title ?? '');
	const isSite = $derived(appId === 'browser' || !!registry.sites[appId]);
	const modeLabels = { local: 'Local', dom: 'DOM', screen: 'Экран' };
	let frameState: FrameState | null = $state(null);
	let browser: SiteWindow | undefined = $state();
	const currentMode = $derived(frameState?.mode ?? 'local');

	function selectMode(event: Event) {
		const select = event.currentTarget as HTMLSelectElement;
		const mode = modeOf(select.value);
		select.value = currentMode;
		if (mode && mode !== currentMode) browser?.setMode(mode);
	}

	const edges: Edge[] = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
	const active = $derived(desktop.active === appId);
	const entry = $derived(workspace.layout.windows[appId]);
	const placement = $derived(entry.placement);
	const shownPlacement = $derived(desktop.compact && !inPane ? 'maximized' : placement);
	const floating = $derived(
		entry.floating ?? initialRect(app ?? { width: 900, height: 610 }, desktop, registry.order.indexOf(appId)),
	);
	let temporary = $state<Rect | null>(null);
	const preview = $derived(desktop.compact ? null : temporary);
	const rect = $derived(
		preview ?? (shownPlacement === 'floating'
			? fitRect(floating, desktop)
			: placedRect(shownPlacement, desktop, desktop.splitPreview ?? workspace.layout.split)),
	);

	let element = $state<HTMLElement>();
	let gesture: { pointerId: number; start: Point; from: Rect; restore: Rect; edge?: Edge } | null = null;

	function point(e: PointerEvent): Point {
		const bounds = area.getBoundingClientRect();
		return { x: e.clientX - bounds.left, y: e.clientY - bounds.top };
	}

	function focus() {
		dispatch({ type: 'focus', id: appId });
	}

	$effect(() => {
		if (active && !hidden && !desktop.picker && element && !element.contains(document.activeElement)) {
			element.focus({ preventScroll: true });
		}
	});

	function start(e: PointerEvent, edge?: Edge) {
		if (desktop.compact || gesture || desktop.gesture || e.button !== 0 || !e.isPrimary) return;
		if (!edge && (e.target as HTMLElement).closest('button, select')) return;
		gesture = { pointerId: e.pointerId, start: point(e), from: rect, restore: floating, edge };
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		if (edge) e.preventDefault();
	}

	function move(e: PointerEvent) {
		if (!gesture || e.pointerId !== gesture.pointerId || desktop.compact) return;
		const p = point(e);
		const { start, from, restore, edge } = gesture;
		if (!temporary && Math.hypot(p.x - start.x, p.y - start.y) < 4) return;
		desktop.gesture = appId;
		desktop.picker = null;
		temporary = edge ? resizeRect(from, edge, start, p, desktop) : moveRect(from, restore, start, p, desktop);
		desktop.preview = edge ? null : snapAt(p, desktop);
	}

	function finish(e: PointerEvent) {
		if (!gesture || e.pointerId !== gesture.pointerId) return;
		if (e.type === 'pointerup' && !desktop.compact) {
			move(e);
			if (temporary) {
				if (desktop.preview) placeWindow(appId, desktop.preview, gesture.restore);
				else placeWindow(appId, 'floating', temporary);
			}
		}
		resetGesture();
	}

	function resetGesture() {
		if (desktop.gesture === appId) {
			desktop.gesture = null;
			desktop.preview = null;
		}
		temporary = null;
		gesture = null;
	}

	onDestroy(resetGesture);

	function toggleMaximize() {
		placeWindow(appId, placement === 'maximized' ? 'floating' : 'maximized', floating);
	}

	function doubleClick(e: MouseEvent) {
		if (!(e.target as HTMLElement).closest('button, select')) toggleMaximize();
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<section
	class="window"
	class:active
	class:compact={desktop.compact}
	data-window={appId}
	data-placement={preview ? 'floating' : shownPlacement}
	aria-label={title}
	{hidden}
	tabindex="-1"
	style={rectStyle(rect)}
	style:z-index={z}
	bind:this={element}
	onpointerdown={focus}
	onfocusin={focus}
	onpointermove={move}
	onpointerup={finish}
	onpointercancel={finish}
	onlostpointercapture={finish}
>
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<header ondblclick={doubleClick} onpointerdown={(e) => start(e)}>
		<TrafficLights
			compact={desktop.compact}
			maximized={placement === 'maximized'}
			onclose={() => hideWindow(appId, 'close')}
			onminimize={() => hideWindow(appId, 'minimize')}
			onmaximize={toggleMaximize}
		/>
		<strong>{title}</strong>
		{#if isSite}
			<select aria-label="Режим просмотра" value={currentMode} onchange={selectMode} disabled={!frameState?.page || frameState.loading}>
				{#each MODES as mode}
					<option value={mode} disabled={mode !== currentMode && !frameState?.modes.includes(mode)}>{modeLabels[mode]}</option>
				{/each}
			</select>
		{/if}
	</header>
	<div class="content">
		{#if isSite}
			<SiteWindow id={appId} {title} onstate={(state) => (frameState = state)} bind:this={browser} />
		{:else if appId === 'terminal'}
			{#await import('../../apps/Terminal/Terminal.svelte') then { default: Terminal }}
				<Terminal />
			{/await}
		{:else if appId === 'wallpapers'}
			{#await import('../../apps/WallpaperApp/WallpaperSelectorApp.svelte') then { default: WallpaperSelector }}
				<WallpaperSelector />
			{/await}
		{:else if appId === 'screen' && screenSelection.machine && !hidden && connection.status === 'ready'}
			{#key screenSelection.machine.id}
				<Screen machine={screenSelection.machine.id} name={screenSelection.machine.name} />
			{/key}
		{:else if appId === 'screen' && !hidden}
			<p class="screen-sign-in">Подключение потеряно. Проверьте вход.</p>
		{:else if appId === 'settings'}
			<Settings />
		{/if}
	</div>
	{#if !desktop.compact && (placement === 'floating' || temporary)}
		{#each edges as edge (edge)}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div class="resize {edge}" data-edge={edge} aria-hidden="true" onpointerdown={(e) => start(e, edge)}></div>
		{/each}
	{/if}
</section>

<style>
	.screen-sign-in { padding: 12px; }
	.window {
		position: absolute;
		display: flex;
		flex-direction: column;
		border-radius: 12px;
		background: var(--window-surface);
		color: var(--system-color-dark);
		box-shadow: 0 0 0 1px var(--window-line), 0 8px 26px #0003;
	}
	.window[hidden] { display: none; }
	.window.active { box-shadow: 0 0 0 1px var(--window-line), 0 20px 45px #0005; }
	.window.compact { border-radius: 0; box-shadow: none; }

	header {
		display: grid;
		grid-template-columns: 78px minmax(0, 1fr) 78px;
		align-items: center;
		flex: none;
		height: 42px;
		padding: 0 8px;
		border-bottom: 1px solid var(--window-line);
		background: var(--window-bar);
		border-radius: inherit;
		border-end-start-radius: 0;
		border-end-end-radius: 0;
		touch-action: none;
		user-select: none;
	}
	.window:not(.compact) header, .window:not(.compact) strong { cursor: grab; }
	strong {
		text-align: center;
		font-size: 14px;
		font-weight: 600;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	select { justify-self: end; min-height: 30px; border: 1px solid var(--window-line); border-radius: 6px; cursor: pointer; }
	.content {
		flex: 1;
		min-height: 0;
		min-width: 0;
		overflow: auto;
		border-end-start-radius: inherit;
		border-end-end-radius: inherit;
	}
	.resize { position: absolute; z-index: 3; touch-action: none; }
	.n, .s { left: 12px; right: 12px; height: 6px; cursor: ns-resize; }
	.e, .w { top: 12px; bottom: 12px; width: 6px; cursor: ew-resize; }
	.n, .ne, .nw { top: 0; }
	.s, .se, .sw { bottom: 0; }
	.e, .ne, .se { right: 0; }
	.w, .nw, .sw { left: 0; }
	.ne, .nw, .se, .sw { width: 12px; height: 12px; }
	.nw, .se { cursor: nwse-resize; }
	.ne, .sw { cursor: nesw-resize; }
</style>
