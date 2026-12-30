// The apps a new desk is offered at first sign-in. BezHands is asked first:
// its own page is the hub Cloud OS talks to, and a card it lists may state an
// app's page in meta.web_url. What it did not state, a person types. Pure
// decisions only.

import { siteID, webURL, type Page, type Sites } from './registry.ts';

export const FIRST_APPS = [
	{ key: 'grepmesh', title: 'GrepMesh' },
	{ key: 'herder', title: 'Agent Herder' },
	{ key: 'bezhands', title: 'BezHands' },
] as const;

export type FirstAppKey = (typeof FIRST_APPS)[number]['key'];
export type FirstAddresses = Partial<Record<FirstAppKey, string>>;

export type OfferRow = { key: FirstAppKey; title: string; picked: boolean; address: string };

/** The `servers` of discover: a card naming an app may state its page in meta.web_url. */
export function knownAddresses(cards: unknown, hub: string): FirstAddresses {
	const out: FirstAddresses = {};
	const own = webURL(hub);
	if (own) out.bezhands = own.href;
	const rows = Array.isArray(cards) ? cards : [];
	for (const { key } of FIRST_APPS) {
		if (key === 'bezhands') continue;
		for (const card of rows) {
			const c = card as Record<string, any> | null;
			const names = [c?.server_id, c?.name, c?.label].map((v) => String(v ?? '').toLowerCase());
			if (!names.some((name) => name.includes(key))) continue;
			const url = webURL(c?.meta?.web_url);
			if (url) {
				out[key] = url.href;
				break;
			}
		}
	}
	return out;
}

export type Choice = { pages: Page[]; missing: string[] };

/** Pages to install from the offer: picked rows with a web address, not yet on the desk. */
export function chosenPages(rows: OfferRow[], sites: Sites): Choice {
	const pages: Page[] = [];
	const missing: string[] = [];
	for (const { title, picked, address } of rows) {
		if (!picked) continue;
		const url = webURL(address.trim());
		if (!url) missing.push(title);
		else if (!sites[siteID(url.href)]) pages.push({ url: url.href, title, icon: null });
	}
	return { pages, missing };
}

/** Every app picked; an address BezHands stated is already in place. */
export function offerRows(known: FirstAddresses): OfferRow[] {
	return FIRST_APPS.map(({ key, title }) => ({ key, title, picked: true, address: known[key] ?? '' }));
}
