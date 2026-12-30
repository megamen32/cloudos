import { asset } from '🍎/lib/assets';
import { decodeDefaults } from '🍎/lib/defaults';
import { assistantSettings, browserSettings, deskExtras, firstApps, hadAssistantSettings, hadBrowserSettings, saveSite } from './registry.svelte';

const HUB_KEY = 'cloudos:hub';

/** Network adapter: fetch the adjacent optional file once, bypassing caches. */
export async function loadDeskDefaults(): Promise<void> {
	try {
		const response = await fetch(asset('defaults.json'), { cache: 'no-store' });
		if (!response.ok) return;
		const defaults = decodeDefaults(await response.text());
		if (!defaults) return;
		if (localStorage.getItem(HUB_KEY) === null && defaults.hub) localStorage.setItem(HUB_KEY, defaults.hub);
		if (!hadBrowserSettings && defaults.browser) browserSettings.url = defaults.browser;
		if (!hadAssistantSettings && defaults.assistant) assistantSettings.address = defaults.assistant;
		if (defaults.apps.length) {
			for (const app of defaults.apps) {
				const id = saveSite({ title: app.title, url: app.url, icon: app.icon }, 'dom');
				if (!deskExtras.dock?.includes(id)) deskExtras.dock = [...(deskExtras.dock ?? []), id];
			}
			if (localStorage.getItem('cloudos:first-apps') === null) firstApps.done = true;
		}
	} catch {
		// Optional file, unavailable or invalid: keep the ordinary desktop usable.
	}
}
