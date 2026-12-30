import { asset } from '🍎/lib/assets';
import { addressWithDefault, decodeDefaults } from '🍎/lib/defaults';
import { assistantSettings, browserSettings, installDefaultApps } from './registry.svelte';

const HUB_KEY = 'cloudos:hub';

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
		if (localStorage.getItem(HUB_KEY) === null && defaults.hub) localStorage.setItem(HUB_KEY, defaults.hub);
		browserSettings.url = addressWithDefault(browserSettings.url, defaults.browser);
		assistantSettings.address = addressWithDefault(assistantSettings.address, defaults.assistant);
		installDefaultApps(defaults.apps);
	} catch {
		// Optional file, unavailable or invalid: keep the ordinary desktop usable.
	}
}
