<script lang="ts">
	import { onDestroy } from 'svelte';
	import { apps_config } from '🍎/configs/apps/apps-config';
	import {
		appIds, desktop, dispatch, hideWindow, placeWindow, workspace,
	} from '🍎/state/apps.svelte';
	import type { AppID } from '🍎/state/apps.svelte';
	import AppNexus from '../../apps/AppNexus.svelte';
	import TrafficLights from './TrafficLights.svelte';
	import { fitRect, initialRect, moveRect, placedRect, rectStyle, resizeRect, snapAt } from './geometry';
	import type { Edge, Point, Rect } from './geometry';

	const { appId, area, z, hidden }: { appId: AppID; area: HTMLElement; z: number; hidden: boolean } = $props();
	const edges: Edge[] = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
	const active = $derived(desktop.active === appId);
	const entry = $derived(workspace.layout.windows[appId]);
	const placement = $derived(entry.placement);
	const floating = $derived(
		entry.floating ?? initialRect(apps_config[appId], desktop, appIds.indexOf(appId)),
	);
	const rect = $derived(
		desktop.compact ? placedRect('maximized', desktop, 0.5)
			: temporary ?? (placement === 'floating'
				? fitRect(floating, desktop)
				: placedRect(placement, desktop, desktop.splitPreview ?? workspace.layout.split)),
	);

	let element = $state<HTMLElement>();
	let temporary = $state<Rect | null>(null);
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
		if (!edge && (e.target as HTMLElement).closest('button')) return;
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
		if (!(e.target as HTMLElement).closest('button')) toggleMaximize();
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<section
	class="window"
	class:active
	class:compact={desktop.compact}
	data-window={appId}
	data-placement={desktop.compact ? 'maximized' : temporary ? 'floating' : placement}
	aria-label={apps_config[appId].title}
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
		<strong>{apps_config[appId].title}</strong>
	</header>
	<div class="content">
		<AppNexus app_id={appId} is_being_dragged={desktop.gesture !== null} />
	</div>
	{#if !desktop.compact && (placement === 'floating' || temporary)}
		{#each edges as edge (edge)}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div class="resize {edge}" data-edge={edge} aria-hidden="true" onpointerdown={(e) => start(e, edge)}></div>
		{/each}
	{/if}
</section>

<style>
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
