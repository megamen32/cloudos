// Pure parts of talking to BezHands over /mcp: protocol framing, the version
// gate, failure wording and the shapes of tool answers. Rights are decided by
// BezHands; this file only words its answer for a person.

export const MCP_PROTOCOL = '2025-06-18';

/**
 * Oldest BezHands build Cloud OS works with: the current release and the one
 * before it. Raise it together with each BezHands release.
 */
export const BEZHANDS_MIN_BUILD = 1278;

export type Version = { kind: 'ok' } | { kind: 'update'; build: number };

/** "1279", "1280-dev.7" and similar carry the build first; dev builds pass. */
export function versionVerdict(version: unknown, min = BEZHANDS_MIN_BUILD): Version {
	const m = /^\s*(\d+)/.exec(String(version ?? ''));
	if (!m) return { kind: 'ok' };
	const build = Number(m[1]);
	return build >= min ? { kind: 'ok' } : { kind: 'update', build };
}

export type FailureKind = 'auth' | 'denied' | 'update' | 'conflict' | 'missing' | 'network' | 'failed';

export class BezHandsError extends Error {
	kind: FailureKind;
	constructor(kind: FailureKind, message: string) {
		super(message);
		this.kind = kind;
	}
}

export function rpcBody(id: number, method: string, params: unknown) {
	return { jsonrpc: '2.0', id, method, params };
}

/** The hub answers JSON; a streaming answer carries the reply in data lines. */
export function parseRpcText(text: string, content_type: string): Record<string, any> | null {
	try {
		if (!content_type.includes('text/event-stream')) return JSON.parse(text);
		const data = text
			.split('\n')
			.filter((l) => l.startsWith('data:'))
			.map((l) => l.slice(5).trim())
			.filter(Boolean);
		for (let i = data.length - 1; i >= 0; i--) {
			const msg = JSON.parse(data[i]);
			if (msg && ('result' in msg || 'error' in msg)) return msg;
		}
		return null;
	} catch {
		return null;
	}
}

const DENIAL = /(denied|forbidden|not allowed|not permitted|turned off|requires an? (authorized|administrator|owner)|access profile|no right|scope)/i;
const MISSING = /(no such file|does not exist|not exist|cannot find the file|ENOENT)/i;
const CONFLICT = /(no (exact )?match|matches|already exists|old_text)/i;

export function denied(message: string): BezHandsError {
	return new BezHandsError('denied', `BezHands не разрешил: ${message}`);
}

/** Words an HTTP status of /mcp; null when the body should be read. */
export function httpFailure(status: number): BezHandsError | null {
	if (status === 401) return new BezHandsError('auth', 'Подключение отозвано или истекло. Войдите снова.');
	if (status === 403) return denied('нет прав на это действие.');
	if (status >= 500) return new BezHandsError('network', `BezHands не отвечает (${status}).`);
	if (status >= 400) return new BezHandsError('failed', `BezHands вернул ошибку ${status}.`);
	return null;
}

/** JSON-RPC error to a person's message. */
export function rpcFailure(error: { code?: number; message?: string }): BezHandsError {
	const message = String(error?.message ?? 'ошибка');
	if (error?.code === -32003 || DENIAL.test(message)) return denied(message);
	if (error?.code === -32601) return denied('этого действия нет в правах подключения.');
	return new BezHandsError('failed', message);
}

/** A failed tool answer ({status:'failed', error}) to a person's message. */
export function toolFailure(payload: unknown): BezHandsError | null {
	const p = payload as Record<string, any> | null;
	if (!p || typeof p !== 'object') return null;
	const failed = p.status === 'failed' || p.ok === false || p.isError === true || p.executed === false;
	const raw = p.error ?? p.detail ?? (failed ? p.message : undefined);
	if (!failed && !raw) return null;
	const message =
		typeof raw === 'string' ? raw : typeof raw?.message === 'string' ? raw.message : JSON.stringify(raw ?? p);
	if (DENIAL.test(message)) return denied(message);
	if (MISSING.test(message)) return new BezHandsError('missing', message);
	if (CONFLICT.test(message)) return new BezHandsError('conflict', message);
	return new BezHandsError('failed', message);
}

/** An MCP tool result to its payload: structuredContent, else parsed text. A refused call stays a failure. */
export function toolPayload(result: unknown): any {
	const r = result as Record<string, any> | null;
	if (!r || typeof r !== 'object') return r;
	const text = Array.isArray(r.content) ? r.content.find((c: any) => c?.type === 'text')?.text : undefined;
	if (r.isError === true) return { status: 'failed', error: typeof text === 'string' ? text : (r.structuredContent ?? r) };
	if (r.structuredContent !== undefined) return r.structuredContent;
	if (typeof text !== 'string') return r;
	try {
		return JSON.parse(text);
	} catch {
		return { text };
	}
}

/**
 * exec({call}) answers {status, result}; result is the tool's own MCP result
 * or its payload. Returns the tool payload or throws a worded failure.
 */
export function execPayload(structured: unknown): any {
	const s = structured as Record<string, any> | null;
	const outer = toolFailure(s);
	if (outer) throw outer;
	if (s?.status === 'running') return { status: 'running' };
	const inner = toolPayload(s?.result ?? s);
	const failure = toolFailure(inner);
	if (failure) throw failure;
	return inner;
}

export type Computer = { id: string; name: string; online: boolean; last_seen: number | string };

/** discover answers machine cards; only shell machines can run and store. */
export function parseComputers(payload: unknown): Computer[] {
	const rows = (payload as Record<string, any>)?.servers;
	if (!Array.isArray(rows)) return [];
	return rows
		.filter((r) => typeof r?.server_id === 'string' && r.server_id.startsWith('shell:'))
		.map((r) => ({
			id: r.server_id,
			name: String(r.display_name || r.name || r.server_id.slice(6)),
			online: (r.state ?? r.status) === 'online',
			last_seen: r.last_seen ?? '',
		}))
		.sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name));
}

/** "3 машины на связи" for the menu bar; short drops the tail where the bar is narrow. */
export function machinesLabel(count: number, short = false): string {
	const ten = count % 10;
	const hundred = count % 100;
	const word = ten === 1 && hundred !== 11 ? 'машина' : ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14) ? 'машины' : 'машин';
	return `${count} ${word}${short ? '' : ' на связи'}`;
}

/** shell:<host> runs commands; file:<host> is its paired file surface. */
export function fileTarget(machine: string): string {
	return `file:${machine.replace(/^(shell|file):/, '')}`;
}

export function shellTarget(machine: string): string {
	return `shell:${machine.replace(/^(shell|file):/, '')}`;
}

/** shell_exec answers in a few generations of shapes; print what was said. */
export function shellOutput(payload: unknown): string {
	if (payload == null) return '';
	if (typeof payload === 'string') return payload;
	const p = payload as Record<string, any>;
	if (p.status === 'running') return 'Команда ещё выполняется.';
	const r = p.result && typeof p.result === 'object' ? p.result : p;
	const out = String(r.stdout ?? r.output ?? r.text ?? '').replace(/\s+$/, '');
	const err = String(r.stderr ?? '').replace(/\s+$/, '');
	const code = r.exit_code ?? r.exitCode ?? r.returncode;
	const lines = [out, err].filter(Boolean);
	if (typeof code === 'number' && code !== 0) lines.push(`код выхода ${code}`);
	return lines.length ? lines.join('\n') : JSON.stringify(p, null, 2);
}

/** file_editor view raw:true; a partial view is refused, never saved over. */
export function parseFileView(payload: unknown): string {
	const p = payload as Record<string, any> | null;
	if (!p || typeof p.text !== 'string') throw new BezHandsError('failed', 'BezHands не вернул текст файла.');
	if (p.truncated) throw new BezHandsError('failed', 'Файл слишком большой для редактора.');
	return p.text;
}

export function parseExposeUrl(payload: unknown): string {
	const p = payload as Record<string, any> | null;
	const url = p?.url ?? p?.receipt?.url ?? p?.exposure?.url;
	if (typeof url !== 'string' || !url) throw new BezHandsError('failed', 'BezHands не дал ссылку.');
	return url;
}
