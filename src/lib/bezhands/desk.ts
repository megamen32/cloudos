// The desk is one small file on the machine a person chose: Dock apps,
// wallpaper, theme and window places. Phone and computer read and write the
// same file; every write names the exact text it replaces, so two devices
// never overwrite each other. Pure decisions only.

import { mergeSites, parseSites, type Sites } from '../site-apps/registry.ts';

export const DESK_PATH = '.config/cloudos/desk.json';

export const DESK_KEYS = ['sites', 'dock', 'wallpaper', 'theme', 'layout'] as const;
export type DeskKey = (typeof DESK_KEYS)[number];

export type Place = { x: number; y: number; w: number; h: number };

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
			layout: raw.layout && typeof raw.layout === 'object' ? raw.layout : {},
		};
	} catch {
		return null;
	}
}

/** One line, so a whole-file replace is an exact compare-and-swap. */
export function serializeDesk(desk: Desk): string {
	const { v, rev, sites, dock, wallpaper, theme, layout } = desk;
	return JSON.stringify({ v, rev, sites, dock, wallpaper, theme, layout });
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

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
 */
export function planSync(base: Desk | null, local: Desk, remote_text: string | null): Plan {
	const remote = parseDesk(remote_text);
	if (!remote) {
		// No file yet, or one this version cannot read: start it from this device.
		return { action: 'push', desk: { ...local, rev: 1 }, expected: remote_text };
	}
	if (!base) {
		const sites = { ...local.sites, ...remote.sites };
		const joined = { ...remote, sites };
		if (!same(sites, remote.sites)) return { action: 'push', desk: { ...joined, rev: remote.rev + 1 }, expected: remote_text };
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
