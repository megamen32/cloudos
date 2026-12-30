import { asset } from '🍎/lib/assets';
import { seedDefaultApps } from '🍎/lib/defaults';
import type { FirstAddresses } from '🍎/lib/site-apps/first-apps';
import {
	addSite, appTitle, dockOrder, moveDock, parseSites, siteID, withoutSite,
	type AppID, type BuiltinID, type Mode, type Page, type Sites,
} from '🍎/lib/site-apps/registry';
import { persisted } from './persisted.svelte';

export type { AppID } from '🍎/lib/site-apps/registry';

type Builtin = { title: string; width: number; height: number; page?: string };
const builtins: Record<BuiltinID, Builtin> = {
	browser: { title: 'Браузер', width: 900, height: 610 },
	terminal: { title: 'Терминал', page: asset('terminal.html'), width: 680, height: 420 },
	wallpapers: { title: 'Обои', width: 650, height: 460 },
	settings: { title: 'Настройки', width: 540, height: 450 },
};

const saved = persisted('cloudos:site-apps', { sites: {} as Sites, defaultsInstalled: false });
export const deskExtras = persisted('cloudos:desk-extras', { dock: null as string[] | null });
saved.sites = parseSites(saved.sites);
export const registry = {
	get sites() { return saved.sites; },
	get order() { return dockOrder(deskExtras.dock, saved.sites); },
	get storedOrder() { return deskExtras.dock; },
};

export function getApp(id: AppID) {
	const site = saved.sites[id];
	if (site) return { ...site, title: appTitle(site.title), icon: site.icon ?? asset('app-icons/site.svg'), width: 900, height: 610 };
	if (!Object.hasOwn(builtins, id)) return null;
	return { ...builtins[id as BuiltinID], icon: asset(`app-icons/${id}.svg`) };
}

export function saveSite(page: Page, mode: Mode) {
	saved.sites = addSite(saved.sites, page, mode);
	return siteID(page.url);
}

export function installDefaultApps(apps: Page[]) {
	const sites = seedDefaultApps(saved.sites, saved.defaultsInstalled, apps);
	if (!sites) return;
	saved.sites = sites;
	saved.defaultsInstalled = true;
	firstApps.done = true;
}

export function saveMode(id: AppID, mode: Mode) {
	if (saved.sites[id] && saved.sites[id].mode !== mode) saved.sites[id].mode = mode;
}

export function removeSite(id: AppID) {
	saved.sites = withoutSite(saved.sites, id);
	if (deskExtras.dock) deskExtras.dock = deskExtras.dock.filter((item) => item !== id);
}

export function reorderDock(id: AppID, offset: -1 | 1) {
	deskExtras.dock = moveDock(registry.order, id, offset);
}

export function applyRegistry(sites: Sites, order: string[] | null) {
	saved.sites = sites;
	deskExtras.dock = order;
}

/** The first sign-in offers the first apps once; `known` is what BezHands stated. */
export const firstApps = persisted('cloudos:first-apps', { done: false, known: {} as FirstAddresses });

export const assistantSettings = persisted('cloudos:assistant', { address: '' });

export const browserSettings = persisted('cloudos:dombrowser', { url: '' });

// Session capabilities stay inside DOMBrowser. The desktop keeps only an
// opaque, tab-local instance name so reload doesn't allocate a second session.
export function viewerInstance(id: AppID): string {
	const key = 'cloudos:viewer:' + id;
	const existing = sessionStorage.getItem(key);
	if (existing) return existing;
	const instance = crypto.randomUUID();
	sessionStorage.setItem(key, instance);
	return instance;
}
