// Adapter: JSON-RPC over BezHands /mcp with the OAuth token, and the thin
// layer the apps use: machines, a command, a file, a link to a local port.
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
	shellOutput,
	shellTarget,
	toolFailure,
	toolPayload,
	versionVerdict,
	BEZHANDS_MIN_BUILD,
	type Computer,
} from './mcp.ts';
import { accessToken, hubUrl, refresh } from './session.ts';
import { screenState, type ScreenPoint } from './screen.ts';

export { BezHandsError, type Computer };

type Listener = (error: BezHandsError) => void;
const listeners = new Set<Listener>();
let ready: Promise<void> | null = null;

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

async function rpc(method: string, params: unknown, timeout_ms = 60_000, retry = true): Promise<any> {
	const token = await accessToken().catch((e) => fail(e));
	let res: Response;
	try {
		res = await fetch(`${hubUrl()}/mcp`, {
			method: 'POST',
			headers: {
				Authorization: `Bearer ${token}`,
				'Content-Type': 'application/json',
				Accept: 'application/json, text/event-stream',
				'MCP-Protocol-Version': MCP_PROTOCOL,
			},
			body: JSON.stringify(rpcBody(next_id++, method, params)),
			signal: AbortSignal.timeout(timeout_ms),
		});
	} catch {
		throw new BezHandsError('network', 'BezHands не отвечает.');
	}
	if (res.status === 401 && retry && (await refresh())) return rpc(method, params, timeout_ms, false);
	const http = httpFailure(res.status);
	if (http) fail(http);
	const msg = parseRpcText(await res.text(), res.headers.get('content-type') ?? '');
	if (!msg) throw new BezHandsError('failed', 'Непонятный ответ BezHands.');
	if (msg.error) fail(rpcFailure(msg.error));
	return msg.result;
}

/** initialize once per sign-in: checks the BezHands build. */
export function connect(): Promise<void> {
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
			ready = null;
			throw error;
		},
	);
	return ready;
}

/** A tool of the hub itself, named directly. */
async function hubTool(name: string, args: Record<string, unknown>, timeout_ms = 60_000): Promise<any> {
	await connect();
	const payload = toolPayload(await rpc('tools/call', { name, arguments: args }, timeout_ms));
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

type ScreenAction =
	| { action: 'frame' | 'take' | 'release' }
	| ({ action: 'click'; frame: string } & ScreenPoint);

/** Never fall back to exec: it retains responses and cannot arbitrate the mouse. */
export async function desktopScreen(machine: string, session: string, action: ScreenAction) {
	const payload = await hubTool('desktop_screen', { machine, session, ...action }, 10_000);
	const result = screenState(payload);
	if (!result) throw new BezHandsError('failed', 'Не удалось прочитать состояние экрана.');
	return result;
}

export async function runCommand(machine: string, cmd: string, cwd = '', timeout = 25): Promise<string> {
	const args: Record<string, unknown> = { cmd, timeout };
	if (cwd) args.cwd = cwd;
	return shellOutput(await targetTool(shellTarget(machine), 'shell_exec', args, (timeout + 15) * 1000));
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
