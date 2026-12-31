import { asset } from '🍎/lib/assets';
import { addressWithDefault, decodeDefaults, readSetupLink, setupLink } from '🍎/lib/defaults';
import { hasStoredHub } from '🍎/lib/bezhands/session';
import { siteID } from '🍎/lib/site-apps/registry';
import { beginLogin, changeHub, connection } from './connection.svelte';
import { assistantSettings, browserSettings, firstApps, installDefaultApps, registry, saveSite } from './registry.svelte';

export const setup = $state({ offer: null as ReturnType<typeof readSetupLink> });

export function takeSetupLink() {
	const offer = readSetupLink(location.href);
	if (!offer) return;
	history.replaceState(history.state, '', offer.clean);
	setup.offer = offer;
}

export function appsToAdd() {
	const pages = new Map((setup.offer?.defaults?.apps ?? []).map((page) => [siteID(page.url), page]));
	return [...pages].filter(([id]) => !registry.sites[id]).map(([, page]) => page);
}

export function acceptSetup() {
	const defaults = setup.offer?.defaults;
	if (!defaults || connection.busy) return;
	changeHub(defaults.hub);
	if (defaults.browser) browserSettings.url = defaults.browser;
	if (defaults.assistant) assistantSettings.address = defaults.assistant;
	for (const page of appsToAdd()) saveSite(page, 'dom');
	if (defaults.apps.length) firstApps.done = true;
	setup.offer = null;
	void beginLogin();
}

export function currentSetupLink(): string | null {
	return setupLink(location.href, {
		hub: connection.hub,
		browser: browserSettings.url,
		assistant: assistantSettings.address,
		apps: Object.values(registry.sites),
	});
}

/** Optional settings must not delay the desktop if the network or body stalls. */
export async function loadDeskDefaults(): Promise<void> {
	try {
		const response = await fetch(asset('defaults.json'), {
			cache: 'no-store',
			signal: AbortSignal.timeout(2000),
		});
		if (!response.ok) return;
		const defaults = decodeDefaults(await response.text());
		if (!defaults) return;
		if (!hasStoredHub() && defaults.hub) changeHub(defaults.hub);
		browserSettings.url = addressWithDefault(browserSettings.url, defaults.browser);
		assistantSettings.address = addressWithDefault(assistantSettings.address, defaults.assistant);
		installDefaultApps(defaults.apps);
	} catch {
		// Optional file, unavailable or invalid: keep the ordinary desktop usable.
	}
}
