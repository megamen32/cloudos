// REMOVE_AFTER(DOMBrowser): the old Chrome-through-hub browser. Its endpoints
// go away with the separate Cloud OS API; DOMBrowser (plan item 1) replaces
// this window. Machines, commands and files already use lib/bezhands/client.ts.

const BASE = '/api/v1/cloud-os';

export type BrowserConnector = {
	id: string;
	name: string;
	status: string;
	parent: string;
};

async function getJSON<T>(url: string, timeout_ms = 10000): Promise<T> {
	const res = await fetch(url, { signal: AbortSignal.timeout(timeout_ms) });
	if (!res.ok) throw new Error(`HTTP ${res.status}`);
	return (await res.json()) as T;
}

async function postJSON<T>(url: string, body: unknown, timeout_ms = 40000): Promise<T> {
	const res = await fetch(url, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify(body),
		signal: AbortSignal.timeout(timeout_ms),
	});
	const payload = await res.json().catch(() => null);
	if (!res.ok) {
		const detail = payload && (payload.detail || payload.error);
		throw new Error(typeof detail === 'string' ? detail : `HTTP ${res.status}`);
	}
	return payload as T;
}

// ---------------------------------------------------------------------------
// Browser: real Chrome content through the AgentBrowser child MCP.
// ---------------------------------------------------------------------------

export async function listBrowserConnectors(): Promise<BrowserConnector[]> {
	const payload = await getJSON<{ connectors: BrowserConnector[] }>(
		`${BASE}/browser/connectors`,
		6000,
	);
	return payload.connectors ?? [];
}

export async function browserNavigate(connector: string, url: string): Promise<{ title: string }> {
	const payload = await postJSON<Record<string, any>>(
		`${BASE}/browser/navigate`,
		{ connector, url },
		45000,
	);
	const detail = payload?.detail ?? payload?.error;
	if (typeof detail === 'string' && detail) throw new Error(detail);
	return { title: typeof payload.title === 'string' ? payload.title : '' };
}

export async function browserScreenshot(connector: string): Promise<{ image: string; title: string; url: string }> {
	const payload = await postJSON<Record<string, any>>(
		`${BASE}/browser/screenshot`,
		{ connector },
		45000,
	);
	const detail = payload?.detail ?? payload?.error;
	if (typeof detail === 'string' && detail) throw new Error(detail);
	if (typeof payload.image !== 'string' || !payload.image) throw new Error('no image returned');
	return {
		image: payload.image,
		title: typeof payload.title === 'string' ? payload.title : '',
		url: typeof payload.url === 'string' ? payload.url : '',
	};
}

export async function browserSnapshot(connector: string): Promise<string> {
	const payload = await postJSON<Record<string, any>>(
		`${BASE}/browser/snapshot`,
		{ connector },
		40000,
	);
	const detail = payload?.detail ?? payload?.error;
	if (typeof detail === 'string' && detail) throw new Error(detail);
	return typeof payload.snapshot === 'string' ? payload.snapshot : '';
}

export async function browserClick(connector: string, selector: string): Promise<void> {
	const payload = await postJSON<Record<string, any>>(
		`${BASE}/browser/click`,
		{ connector, selector },
		40000,
	);
	const detail = payload?.detail ?? payload?.error;
	if (typeof detail === 'string' && detail) throw new Error(detail);
}

export async function browserTabs(connector: string): Promise<string> {
	const payload = await postJSON<Record<string, any>>(
		`${BASE}/browser/tabs`,
		{ connector },
		30000,
	);
	return typeof payload.tabs === 'string' ? payload.tabs : JSON.stringify(payload, null, 2);
}
