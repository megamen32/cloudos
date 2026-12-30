// The desk is one small file on the machine a person chose: Dock apps,
// wallpaper, theme and window places. Phone and computer read and write the
// same file; every write names the exact text it replaces, so two devices
// never overwrite each other. Pure decisions only.

import type { Layout } from '../../components/Desktop/Window/layout.ts';
import { mergeSites, parseSites, type Sites } from '../site-apps/registry.ts';

export const DESK_PATH = '.config/cloudos/desk.json';

export const DESK_KEYS = ['sites', 'dock', 'wallpaper', 'theme', 'layout'] as const;
export type DeskKey = (typeof DESK_KEYS)[number];

/** Where a window floats, in the shape the desktop moves and resizes it with. */
export type Place = { x: number; y: number; width: number; height: number };

export type Desk = {
	v: 1;
	/** Grows by one with every write; tells which copy is newer. */
	rev: number;
	sites: Sites;
	dock: string[] | null;
	wallpaper: string | null;
	theme: { scheme: string; primaryColor: string } | null;
	layout: Record<string, Place>;
};

export function emptyDesk(): Desk {
	return { v: 1, rev: 0, sites: {}, dock: null, wallpaper: null, theme: null, layout: {} };
}

/** Unknown or broken text is no desk; the caller decides what to do. */
export function parseDesk(text: string | null): Desk | null {
	if (text == null) return null;
	try {
		const raw = JSON.parse(text);
		if (!raw || raw.v !== 1 || typeof raw.rev !== 'number') return null;
		return {
			v: 1,
			rev: raw.rev,
			sites: parseSites(raw.sites),
			dock: Array.isArray(raw.dock) ? raw.dock.map(String) : null,
			wallpaper: typeof raw.wallpaper === 'string' ? raw.wallpaper : null,
			theme:
				raw.theme && typeof raw.theme.scheme === 'string'
					? { scheme: raw.theme.scheme, primaryColor: String(raw.theme.primaryColor ?? '') }
					: null,
			layout: parsePlaces(raw.layout),
		};
	} catch {
		return null;
	}
}

/** Only whole places from the file; anything else is no place. */
export function parsePlaces(value: unknown): Record<string, Place> {
	const out: Record<string, Place> = {};
	if (!value || typeof value !== 'object') return out;
	for (const [id, raw] of Object.entries(value)) {
		const p = raw as Partial<Place> | null;
		if (!p || typeof p !== 'object') continue;
		if (![p.x, p.y, p.width, p.height].every((n) => typeof n === 'number' && Number.isFinite(n))) continue;
		if (p.width > 0 && p.height > 0) out[id] = { x: p.x, y: p.y, width: p.width, height: p.height };
	}
	return out;
}

/** One line, so a whole-file replace is an exact compare-and-swap. */
export function serializeDesk(desk: Desk): string {
	const { v, rev, sites, dock, wallpaper, theme, layout } = desk;
	return JSON.stringify({ v, rev, sites, dock, wallpaper, theme, layout });
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * The desk's copy of the window places: one per window that has one, in a
 * fixed order so two devices holding the same places write the same text.
 */
export function placesOf<ID extends string>(layout: Layout<ID>): Record<string, Place> {
	const out: Record<string, Place> = {};
	for (const id of Object.keys(layout.windows).sort() as ID[]) {
		const floating = layout.windows[id]?.floating;
		if (floating) out[id] = { x: floating.x, y: floating.y, width: floating.width, height: floating.height };
	}
	return out;
}

/** The same layout with the desk's places; a window the desk does not know keeps its own. */
export function withPlaces<ID extends string>(layout: Layout<ID>, places: Record<string, Place>): Layout<ID> {
	let next = layout;
	for (const [id, place] of Object.entries(places)) {
		const key = id as ID;
		const entry = next.windows[key];
		if (entry && same(entry.floating, place)) continue;
		if (next === layout) next = { ...layout, windows: { ...layout.windows } };
		next.windows[key] = { status: 'closed', placement: 'floating', ...entry, floating: { ...place } };
	}
	return next;
}

/** Three-way merge per key: what this device changed wins, the rest is remote. */
export function mergeDesk(base: Desk, local: Desk, remote: Desk): Desk {
	const out: Desk = { ...remote };
	for (const key of DESK_KEYS) {
		if (key === 'sites') out.sites = mergeSites(base.sites, local.sites, remote.sites);
		else if (!same(base[key], local[key])) (out as any)[key] = local[key];
	}
	return out;
}

export function sameContent(a: Desk, b: Desk): boolean {
	return DESK_KEYS.every((k) => same(a[k], b[k]));
}

export type Plan =
	| { action: 'none'; desk: Desk }
	| { action: 'pull'; desk: Desk }
	| { action: 'push'; desk: Desk; expected: string | null };

/**
 * base: last copy both sides agreed on; local: this device now;
 * remote_text: the file as read (null when there is none yet).
 * expected is the exact text the write must replace (null: create).
 * agreed is false until the first sync with the machine: then the file is the
 * truth, this device's sites join it, and what it changed since `base` stays.
 */
export function planSync(base: Desk | null, local: Desk, remote_text: string | null, agreed = base !== null): Plan {
	const remote = parseDesk(remote_text);
	if (!remote) {
		// No file yet, or one this version cannot read: start it from this device.
		return { action: 'push', desk: { ...local, rev: 1 }, expected: remote_text };
	}
	if (!agreed) {
		const joined: Desk = { ...(base ? mergeDesk(base, local, remote) : remote), sites: { ...local.sites, ...remote.sites } };
		if (!sameContent(joined, remote)) return { action: 'push', desk: { ...joined, rev: remote.rev + 1 }, expected: remote_text };
		return { action: 'pull', desk: remote };
	}
	const edited = base ? !sameContent(base, local) : false;
	if (!edited) {
		return sameContent(local, remote) && local.rev === remote.rev
			? { action: 'none', desk: remote }
			: { action: 'pull', desk: remote };
	}
	const merged = mergeDesk(base, local, remote);
	if (sameContent(merged, remote)) return { action: 'pull', desk: remote };
	return { action: 'push', desk: { ...merged, rev: remote.rev + 1 }, expected: remote_text };
}
