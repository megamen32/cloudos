// Adapter: JSON-RPC over BezHands /mcp with the OAuth token, and the thin
// layer the apps use: machines, commands, files and links to local ports.
// BezHands decides rights; a refusal reaches the person in its own words.

import {
	BezHandsError,
	MCP_PROTOCOL,
	execPayload,
	fileTarget,
	httpFailure,
	parseComputers,
	parseExposeUrl,
	parseFileView,
	parseRpcText,
	rpcBody,
	rpcFailure,
	shellTarget,
	toolFailure,
	toolPayload,
	versionVerdict,
	BEZHANDS_MIN_BUILD,
	type Computer,
} from './mcp.ts';
import { accessToken, hubUrl, refresh } from './session.ts';

export { BezHandsError, type Computer };

type Listener = (error: BezHandsError) => void;
const listeners = new Set<Listener>();
let ready: Promise<void> | null = null;
let revision = 0;

export function forgetConnection() {
	revision++;
	ready = null;
}

/** Connection state follows auth and version failures from any app. */
export function onConnectionFailure(fn: Listener): () => void {
	listeners.add(fn);
	return () => listeners.delete(fn);
}

function fail(error: BezHandsError): never {
	if (error.kind === 'auth' || error.kind === 'update') {
		if (error.kind === 'auth') ready = null;
		for (const fn of listeners) fn(error);
	}
	throw error;
}

let next_id = 1;

export async function rpc(method: string, params: unknown, timeout_ms = 60_000, retry = true): Promise<any> {
	const hub = hubUrl();
	const before = revision;
	function checkConnection() {
		if (before !== revision || hub !== hubUrl()) throw new BezHandsError('auth', 'Подключение изменилось.');
	}
	const token = await accessToken().catch((e) => { checkConnection(); return fail(e); });
	checkConnection();
	let res: Response;
	try {
		res = await fetch(`${hub}/mcp`, {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${token}`,
				'Content-Type': 'application/json',
				Accept: 'application/json, text/event-stream',
			},
			body: JSON.stringify(rpcBody(next_id++, method, params)),
			signal: AbortSignal.timeout(timeout_ms),
		});
	} catch {
		throw new BezHandsError('network', 'BezHands не отвечает.');
	}
	checkConnection();
	if (res.status === 401 && retry) {
		const renewed = await refresh();
		checkConnection();
		if (renewed) return rpc(method, params, timeout_ms, false);
	}
	const http = httpFailure(res.status);
	if (http) fail(http);
	const msg = parseRpcText(await res.text(), res.headers.get('content-type') ?? '');
	checkConnection();
	if (!msg) throw new BezHandsError('failed', 'Непонятный ответ BezHands.');
	if (msg.error) fail(rpcFailure(msg.error));
	return msg.result;
}

/** initialize once per sign-in: checks the BezHands build. */
export function connect(): Promise<void> {
	const before = revision;
	ready ??= rpc('initialize', {
		protocolVersion: MCP_PROTOCOL,
		capabilities: {},
		clientInfo: { name: 'cloud-os', version: '0.1.0' },
	}).then(
		(result) => {
			const verdict = versionVerdict(result?.serverInfo?.version);
			if (verdict.kind === 'update') {
				fail(
					new BezHandsError(
						'update',
						`Обновите BezHands: нужна версия ${BEZHANDS_MIN_BUILD} или новее, у вас ${verdict.build}.`,
					),
				);
			}
		},
		(error) => {
			if (before === revision) ready = null;
			throw error;
		},
	);
	return ready;
}

/** Raw Hub tool payload: a failed job can still have output and an exit status. */
export async function callTool(name: string, args: Record<string, unknown>) {
	await connect();
	return toolPayload(await rpc('tools/call', { name, arguments: args }));
}

async function hubTool(name: string, args: Record<string, unknown>): Promise<any> {
	const payload = await callTool(name, args);
	const failure = toolFailure(payload);
	if (failure) throw failure;
	return payload;
}

/** One tool on one target through exec({call}), as ChatGPT and Claude do. */
async function targetTool(target: string, tool: string, args: Record<string, unknown>, timeout_ms = 60_000) {
	await connect();
	const result = await rpc('tools/call', { name: 'exec', arguments: { call: { target, tool, args } } }, timeout_ms);
	return execPayload(toolPayload(result));
}

/** Machine and child cards as BezHands states them; one may carry an app's page. */
export async function discoverCards(): Promise<unknown[]> {
	return (await hubTool('discover', {}))?.servers ?? [];
}

export async function listComputers(): Promise<Computer[]> {
	return parseComputers({ servers: await discoverCards() });
}

const MAX_FILE = 4 << 20;

/** Whole text of a file; a missing file fails with kind 'missing'. */
export async function readFile(machine: string, path: string): Promise<string> {
	const payload = await targetTool(fileTarget(machine), 'file_editor', {
		action: 'view',
		path,
		raw: true,
		start_line: 1,
		end_line: 10_000_000,
		max_bytes: MAX_FILE,
	});
	return parseFileView(payload);
}

/**
 * Writes only over the exact text that was read (null: the file must not
 * exist yet). Someone else's change fails with kind 'conflict'. An empty file
 * cannot be replaced in one call, and delete-then-create could erase a write
 * that landed in between, so it is refused instead.
 */
export async function writeFile(machine: string, path: string, text: string, expected: string | null) {
	const target = fileTarget(machine);
	if (expected === text) return;
	if (expected === '') throw new BezHandsError('failed', 'Файл стола пуст. Удалите его на машине стола.');
	if (expected === null) {
		await targetTool(target, 'file_editor', { action: 'create', path, content: text });
		return;
	}
	await targetTool(target, 'file_editor', { action: 'str_replace', path, old_text: expected, new_text: text });
}

/** A private HTTPS link to a port listening on the machine's loopback. */
export async function exposePort(machine: string, port: number): Promise<string> {
	const payload = await targetTool('hub', 'expose_service', {
		action: 'create',
		target: shellTarget(machine),
		port,
		private: true,
	});
	return parseExposeUrl(payload);
}
