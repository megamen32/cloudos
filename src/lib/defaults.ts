import { assistantAddress } from './assistant/policy.ts';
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
	const hub = pageMetadata({ url: raw.hub, title: 'BezHands' })?.url ?? '';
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

export function addressWithDefault(saved: string | null, fallback: string): string {
	return saved?.trim() ? saved : fallback;
}

export function seedDefaultApps(sites: Sites, installed: boolean, apps: Page[]): Sites | null {
	if (installed || !apps.length) return null;
	return apps.reduce((current, page) => addSite(current, page, 'dom'), sites);
}
