export const MODES = ['local', 'dom', 'screen'] as const;
export type Mode = (typeof MODES)[number];

export type Page = { url: string; title: string; icon: string | null };
export type SiteApp = Page & { mode: Mode };
export type Sites = Record<string, SiteApp>;

const builtinIds = ['browser', 'terminal', 'wallpapers', 'settings'] as const;
export type BuiltinID = (typeof builtinIds)[number] | 'screen';
export type AppID = BuiltinID | `site:${string}`;

const makeURL = (text: string, base?: string) => {
	try { return new URL(text, base); } catch { return null; }
};

export function webURL(value: unknown, base?: string): URL | null {
	if (typeof value !== 'string' || value.length > 4096) return null;
	const url = makeURL(value, base);
	return url && ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url : null;
}

export type Destination = { url: string } | { port: number; path: string };

export function portNumber(value: string): number | null {
	const port = Number(value);
	return /^\d{1,5}$/.test(value) && port > 0 && port <= 65535 ? port : null;
}

export function destination(value: string): Destination | null {
	const raw = value.trim();
	const local = /^:?(\d+)([/?#].*)?$/.exec(raw);
	if (local) {
		const port = portNumber(local[1]);
		return port ? { port, path: local[2] ?? '/' } : null;
	}
	const url = webURL(/^[\w.-]+:\d+(?:[/?#]|$)/.test(raw) || !/^[\w+.-]+:/.test(raw) ? `https://${raw}` : raw);
	if (!url || !raw) return null;
	if (['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
		const port = Number(url.port) || (url.protocol === 'https:' ? 443 : 80);
		return { port, path: url.pathname + url.search + url.hash };
	}
	return { url: url.href };
}

export function exposedURL(link: string, path: string): string | null {
	const url = webURL(link);
	if (!url || url.protocol !== 'https:' || !path.startsWith('/') && !/^[?#]/.test(path)) return null;
	// Never let a loopback path change the origin assigned by the publisher.
	const target = new URL(url.href);
	const suffix = new URL(url.origin + (path.startsWith('/') ? path : '/' + path));
	target.pathname = url.pathname.replace(/\/$/, '') + suffix.pathname;
	for (const [key, value] of suffix.searchParams) target.searchParams.append(key, value);
	target.hash = suffix.hash;
	return target.href;
}

export function pageMetadata(value: unknown): Page | null {
	if (!value || typeof value !== 'object') return null;
	const { url: rawURL, title, icon } = value as Partial<Page>;
	const url = webURL(rawURL);
	if (!url) return null;
	const name = typeof title === 'string' ? title.replace(/\s+/g, ' ').trim().slice(0, 100) : '';
	const thumbnail = typeof icon === 'string' && icon.length <= 12000 &&
		/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(icon) ? icon : null;
	return { url: url.href, title: name || url.hostname, icon: thumbnail ?? webURL(icon, url.href)?.href ?? null };
}

export function modeOf(value: unknown): Mode | null {
	return MODES.find((mode) => mode === value) ?? null;
}

export function siteID(url: string): `site:${string}` {
	return `site:${url}`;
}

export function parseSites(value: unknown): Sites {
	if (!value || typeof value !== 'object') return {};
	const sites: Sites = {};
	for (const [key, raw] of Object.entries(value as Record<string, Partial<SiteApp>>)) {
		const page = pageMetadata(raw);
		if (page && key === siteID(page.url)) sites[key] = { ...page, mode: modeOf(raw.mode) ?? 'local' };
	}
	return sites;
}

export function addSite(sites: Sites, page: Page, mode: Mode): Sites {
	const id = siteID(page.url);
	if (sites[id]) return sites;
	return { ...sites, [id]: { ...page, mode } };
}

export function withoutSite(sites: Sites, id: AppID): Sites {
	if (!sites[id]) return sites;
	const next = { ...sites };
	delete next[id];
	return next;
}

export function appTitle(title: string): string {
	return title === 'GrepMesh' ? 'Найти файл' : title;
}

export function dockOrder(order: string[] | null, sites: Sites): AppID[] {
	const ids = Object.keys(sites) as (keyof Sites & AppID)[];
	const search = ids.find((id) => sites[id].title === 'GrepMesh');
	const known = new Set<AppID>([...(search ? [search] : []), ...builtinIds, ...ids]);
	return [...new Set([...(order ?? []), ...known])].filter((id): id is AppID => known.has(id as AppID));
}

export function moveDock(order: AppID[], id: AppID, offset: -1 | 1): AppID[] {
	const from = order.indexOf(id);
	const to = from + offset;
	if (from < 0 || to < 0 || to >= order.length) return order;
	const next = [...order];
	[next[from], next[to]] = [next[to], next[from]];
	return next;
}

export function mergeSites(base: Sites, local: Sites, remote: Sites): Sites {
	const next = { ...remote };
	for (const id of new Set([...Object.keys(base), ...Object.keys(local)])) {
		if (JSON.stringify(base[id]) === JSON.stringify(local[id])) continue;
		if (local[id]) next[id] = local[id];
		else delete next[id];
	}
	return next;
}
