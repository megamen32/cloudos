import { getApp, registry, removeSite, saveSite, screenSelection, type AppID } from './registry.svelte';
import { webURL } from '🍎/lib/site-apps/registry';
import { hubUrl } from '🍎/lib/bezhands/session';
import type { Computer } from '🍎/lib/bezhands/client';
import { COMPACT_WIDTH, initialRect, opposite } from '🍎/components/Desktop/Window/geometry';
import type { Placement, Rect, Side } from '🍎/components/Desktop/Window/geometry';
import { atSide, updateLayout, visibleWindows } from '🍎/components/Desktop/Window/layout';
import type { Layout, WindowAction } from '🍎/components/Desktop/Window/layout';
import { persisted } from './persisted.svelte';

export type { AppID } from './registry.svelte';
export type WindowCommand = Placement | 'minimize';

export const workspace = persisted('cloudos:windows', {
	layout: { order: [], windows: {}, split: 0.5 } as Layout<AppID>,
});

export const desktop = $state({
	width: 0,
	height: 0,
	get compact() { return this.width <= COMPACT_WIDTH; },
	get active() { return visibleWindows(workspace.layout).filter(getApp).at(-1); },
	gesture: null as AppID | 'divider' | null,
	preview: null as Exclude<Placement, 'floating'> | null,
	splitPreview: null as number | null,
	picker: null as { anchor: AppID; side: Side } | null,
});

export function dispatch(action: WindowAction<AppID>) {
	const next = updateLayout(workspace.layout, action);
	if (next !== workspace.layout) workspace.layout = next;
}

function initialFloating(id: AppID): Rect | undefined {
	// Phone layout must not overwrite the saved desktop size or seed it from a narrow viewport.
	const app = getApp(id);
	if (app && !desktop.compact && desktop.height > 0) return initialRect(app, desktop, registry.order.indexOf(id));
}

export function openWindow(id: AppID) {
	if (!getApp(id)) return;
	desktop.picker = null;
	dispatch({ type: 'open', id, floating: initialFloating(id) });
}

export function openScreen(machine: Computer) {
	if (!machine.online) return;
	screenSelection.machine = machine;
	openWindow('screen');
}

/** BezHands is an app like any site; the first click puts it in the Dock. */
export function openBezHands() {
	const hub = webURL(hubUrl());
	if (hub) openWindow(saveSite({ url: hub.href, title: 'BezHands', icon: null }, 'local'));
}

export function hideWindow(id: AppID, type: 'close' | 'minimize') {
	if (desktop.picker?.anchor === id) desktop.picker = null;
	dispatch({ type, id });
	if (id === 'screen' && type === 'close') screenSelection.machine = null;
}

export function placeWindow(id: AppID, placement: Placement, floating?: Rect) {
	dispatch({
		type: 'place', id, placement,
		floating: floating ?? workspace.layout.windows[id]?.floating ?? initialFloating(id),
	});
	desktop.picker = null;
	if (placement === 'left' || placement === 'right') {
		const side = opposite(placement);
		if (!atSide(workspace.layout, side)) desktop.picker = { anchor: id, side };
	}
}

export function chooseWindow(id: AppID) {
	const side = desktop.picker?.side;
	if (side) placeWindow(id, side);
}

export function runWindowCommand(id: AppID, command: WindowCommand) {
	if (command === 'minimize') hideWindow(id, 'minimize');
	else placeWindow(id, command);
}

export function deleteSiteWindow(id: AppID) {
	if (!registry.sites[id]) return;
	hideWindow(id, 'close');
	const { [id]: _, ...windows } = workspace.layout.windows;
	workspace.layout = { ...workspace.layout, order: workspace.layout.order.filter((item) => item !== id), windows };
	removeSite(id);
}
