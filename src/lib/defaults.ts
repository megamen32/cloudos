import { assistantAddress } from './assistant/policy.ts';
import { hubAddress } from './bezhands/address.ts';
import { base64url, redirectUriOf } from './bezhands/oauth.ts';
import { addSite, pageMetadata, type Page, type Sites } from './site-apps/registry.ts';

export type DeskDefaults = {
	hub: string;
	browser: string;
	assistant: string;
	apps: Page[];
};

/** Validate the optional public defaults document without throwing on bad input. */
export function parseDefaults(input: unknown): DeskDefaults | null {
	if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
	const raw = input as Record<string, unknown>;
	const hub = hubAddress(raw.hub);
	const browser = pageMetadata({ url: raw.browser, title: 'Браузер' })?.url ?? '';
	const assistant = assistantAddress(raw.assistant)?.address ?? '';
	const apps = Array.isArray(raw.apps) ? raw.apps.flatMap((item) => {
		if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
		const row = item as Record<string, unknown>;
		const page = pageMetadata({ url: row.url, title: row.title, icon: row.icon });
		return page && typeof row.title === 'string' && row.title.trim()
			? [page]
			: [];
	}) : [];
	return { hub, browser, assistant, apps };
}

/** Table: absent/malformed JSON -> no setup; valid fields -> normalized defaults. */
export function decodeDefaults(text: string | null): DeskDefaults | null {
	if (text === null) return null;
	try { return parseDefaults(JSON.parse(text)); } catch { return null; }
}

const SETUP = '#setup=';

/** No offer for an ordinary fragment; an invalid offer still has to be removed. */
export function readSetupLink(href: string): { clean: string; defaults: DeskDefaults | null } | null {
	const url = new URL(href);
	if (!url.hash.startsWith(SETUP)) return null;
	const payload = url.hash.slice(SETUP.length);
	url.hash = '';
	let defaults: DeskDefaults | null = null;
	if (/^[A-Za-z0-9_-]+$/.test(payload)) {
		try {
			const bytes = Uint8Array.from(atob(payload.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
			defaults = decodeDefaults(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
		} catch { /* Invalid base64url or UTF-8. */ }
	}
	return { clean: url.href, defaults: defaults?.hub ? defaults : null };
}

/** Export only public configuration fields, not session, OAuth or machine state. */
export function setupLink(href: string, settings: DeskDefaults): string | null {
	const defaults = parseDefaults(settings);
	if (!defaults?.hub) return null;
	return redirectUriOf(href) + SETUP + base64url(new TextEncoder().encode(JSON.stringify(defaults)));
}

export function addressWithDefault(saved: string | null, fallback: string): string {
	return saved?.trim() ? saved : fallback;
}

export function seedDefaultApps(sites: Sites, installed: boolean, apps: Page[]): Sites | null {
	if (installed || !apps.length) return null;
	return apps.reduce((current, page) => addSite(current, page, 'dom'), sites);
}
