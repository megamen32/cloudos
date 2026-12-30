import type { FrameState } from '../site-apps/frame.ts';
import type { AppID } from '../site-apps/registry.ts';

export type PageRequest =
	| { name: 'browser_snapshot' }
	| { name: 'browser_click' | 'browser_type'; snapshot: string; target: number; text?: string };

type Viewer = {
	state: () => FrameState | null;
	call: (request: PageRequest, signal: AbortSignal) => Promise<unknown>;
};

const viewers = new Map<AppID, Viewer>();

export function attachViewer(id: AppID, viewer: Viewer) {
	viewers.set(id, viewer);
	return () => { if (viewers.get(id) === viewer) viewers.delete(id); };
}

export function viewerFor(id: AppID) {
	return viewers.get(id);
}
