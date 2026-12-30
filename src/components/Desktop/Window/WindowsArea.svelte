<script lang="ts">
	import { chooseWindow, desktop, dispatch, workspace } from '🍎/state/apps.svelte';
	import { getApp, registry } from '🍎/state/registry.svelte';
	import { atSide, candidates, compactPanes } from './layout';
	import { opposite, placedRect, rectStyle, splitAt } from './geometry';
	import Window from './Window.svelte';
	import WindowPicker from './WindowPicker.svelte';

	let area = $state<HTMLElement>();
	const layout = $derived({ ...workspace.layout, order: workspace.layout.order.filter(getApp) });
	// Moving an iframe to change stacking order reloads its browser session.
	const mountedOrder = $derived([...layout.order].sort());
	const left = $derived(atSide(layout, 'left'));
	const right = $derived(atSide(layout, 'right'));
	const paired = $derived(
		!desktop.compact && !!left && !!right
			&& desktop.gesture !== left && desktop.gesture !== right
			&& layout.windows[desktop.active]?.placement !== 'maximized',
	);
	const dividerZ = $derived(Math.max(layout.order.indexOf(left), layout.order.indexOf(right)) + 1);
	const ratio = $derived(splitAt((desktop.splitPreview ?? layout.split) * desktop.width, desktop));
	const companion = $derived(
		desktop.preview === 'left' || desktop.preview === 'right'
			? atSide(layout, opposite(desktop.preview)) : undefined,
	);
	const previewRatio = $derived(companion && companion !== desktop.gesture ? ratio : 0.5);
	const picker = $derived(desktop.picker);
	const panes = $derived(desktop.compact ? compactPanes(layout, desktop.active, picker) : []);
	let divider: { pointerId: number; startX: number; originalX: number } | null = null;

	function start(e: PointerEvent) {
		if (e.button !== 0 || !e.isPrimary || desktop.gesture) return;
		divider = { pointerId: e.pointerId, startX: e.clientX, originalX: ratio * desktop.width };
		desktop.gesture = 'divider';
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
	}

	function move(e: PointerEvent) {
		if (!divider || divider.pointerId !== e.pointerId) return;
		desktop.splitPreview = splitAt(divider.originalX + e.clientX - divider.startX, desktop);
	}

	function clear() {
		divider = null;
		desktop.gesture = null;
		desktop.splitPreview = null;
	}

	function finish(e: PointerEvent) {
		if (!divider || divider.pointerId !== e.pointerId) return;
		if (e.type === 'pointerup' && paired) {
			move(e);
			dispatch({ type: 'split', ratio: desktop.splitPreview });
		}
		clear();
	}

	$effect(() => {
		if (!paired && desktop.gesture === 'divider') clear();
	});

	function keyResize(e: KeyboardEvent) {
		const step = e.key === 'ArrowLeft' ? -24 : e.key === 'ArrowRight' ? 24 : 0;
		if (!step) return;
		e.preventDefault();
		dispatch({ type: 'split', ratio: splitAt(ratio * desktop.width + step, desktop) });
	}

	function cancelPicker() { desktop.picker = null; }
</script>

<section
	id="windows-area"
	aria-label="Рабочий стол"
	bind:this={area}
	bind:clientWidth={desktop.width}
	bind:clientHeight={desktop.height}
>
	{#each mountedOrder as appId (appId)}
		{#if layout.windows[appId]?.status !== 'closed'}
			<Window
				{appId}
				{area}
				z={layout.order.indexOf(appId) + 1}
				inPane={panes.includes(appId)}
				hidden={layout.windows[appId]?.status !== 'open' || (desktop.compact && desktop.active !== appId && !panes.includes(appId))}
			/>
		{/if}
	{/each}

	{#if desktop.preview && !desktop.compact}
		<div class="preview" aria-hidden="true" style={rectStyle(placedRect(desktop.preview, desktop, previewRatio))}></div>
	{/if}

	<div
		class="divider"
		role="separator"
		tabindex={paired ? 0 : -1}
		aria-label="Граница окон"
		aria-orientation="vertical"
		aria-valuenow={Math.round(ratio * 100)}
		aria-valuemin={Math.round(splitAt(0, desktop) * 100)}
		aria-valuemax={Math.round(splitAt(desktop.width, desktop) * 100)}
		hidden={!paired}
		style:left="{ratio * 100}%"
		style:z-index={dividerZ}
		onpointerdown={start}
		onpointermove={move}
		onpointerup={finish}
		onpointercancel={finish}
		onlostpointercapture={finish}
		onkeydown={keyResize}
	></div>

	{#if picker && getApp(picker.anchor)}
		<WindowPicker
			side={picker.side}
			compact={desktop.compact}
			rect={placedRect(picker.side, desktop, ratio)}
			groups={candidates(layout, registry.order, picker.anchor)}
			choose={chooseWindow}
			cancel={cancelPicker}
		/>
	{/if}
</section>

<style>
	#windows-area {
		position: relative;
		isolation: isolate;
		min-width: 0;
		min-height: 0;
		overflow: clip;
		--window-surface: #fbf9fa;
		--window-bar: #f0eef0;
		--window-line: #25202b25;
	}
	:global(body.dark) #windows-area {
		--window-surface: #23202a;
		--window-bar: #31303a;
		--window-line: #f7efff36;
	}
	.preview {
		position: absolute;
		z-index: 22;
		border: 2px solid var(--system-color-primary);
		border-radius: 12px;
		background: hsla(var(--system-color-primary-hsl), 0.16);
		pointer-events: none;
	}
	.divider {
		position: absolute;
		inset-block: 8px;
		width: 8px;
		transform: translateX(-50%);
		cursor: ew-resize;
		touch-action: none;
		border-radius: 4px;
	}
	.divider:hover, .divider:focus-visible {
		background: hsla(var(--system-color-primary-hsl), 0.4);
	}
</style>
