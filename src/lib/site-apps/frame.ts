import { modeOf, pageMetadata, webURL, type Mode, type Page } from './registry.ts';

export type FrameState = { page: Page | null; mode: Mode; loading: boolean; modes: Mode[]; tools: boolean };
export type FrameEvent =
	| { type: 'ready' }
	| { type: 'focus' }
	| { type: 'origin'; origin: string }
	| { type: 'state'; state: FrameState }
	| { type: 'error' };

export const protocol = 'dombrowser.embed.v1';

export function browserEndpoint(value: string): URL | null {
	const url = webURL(value.trim());
	if (!url || url.hash || url.search) return null;
	return url.protocol === 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) ? url : null;
}

// The first page travels with the window address, so the browser can open the
// window as the owner's own session before it answers.
export function viewerURL(endpoint: URL, host: string, instance: string, page?: string): string {
	const url = new URL(endpoint);
	url.searchParams.set('embed', host);
	url.searchParams.set('instance', instance);
	if (page) url.searchParams.set('url', page);
	return url.href;
}

export function frameEvent(value: unknown, instance: string): FrameEvent | null {
	if (!value || typeof value !== 'object') return null;
	const message = value as Record<string, unknown>;
	if (message.protocol !== protocol || message.instance !== instance) return null;
	if (message.type === 'ready' || message.type === 'focus' || message.type === 'error') return { type: message.type };
	if (message.type === 'origin' && typeof message.origin === 'string') {
		const url = browserEndpoint(message.origin);
		return url && url.origin === message.origin ? { type: 'origin', origin: url.origin } : null;
	}
	if (message.type !== 'state') return null;
	const mode = modeOf(message.mode);
	if (!mode || typeof message.loading !== 'boolean') return null;
	const modes = Array.isArray(message.modes) ? message.modes.map(modeOf).filter((m) => m !== null) : [];
	return { type: 'state', state: { mode, page: pageMetadata(message.page), loading: message.loading, modes, tools: message.tools === true } };
}
