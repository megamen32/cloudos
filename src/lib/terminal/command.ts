// Data contract of the command adapter, not of the terminal renderer.

export type Receipt = {
	id: string;
	marker: string;
	owner_id?: string;
	owner_target?: string;
	owner_endpoint?: string;
};

export type Snapshot =
	| { state: 'running'; output: string; waiting: boolean }
	| { state: 'done'; output: string; cwd?: string; notice?: string }
	| { state: 'lost'; notice: string };

export const MAX_HISTORY = 100;
export const MAX_TRANSCRIPT = 100_000;

export function recall(history: readonly string[], cursor: number | null, draft: string, direction: -1 | 1) {
	const next = Math.max(0, Math.min(history.length, (cursor ?? history.length) + direction));
	return { cursor: next === history.length ? null : next, text: history[next] ?? draft };
}

function quote(text: string) {
	return "'" + text.replaceAll("'", "'\\''") + "'";
}

/** Run in the same shell as the EXIT hook, so even `cd && ...` keeps its final folder. */
export function shellCommand(command: string, marker: string) {
	const finish = `printf '\\n%s%s\\n' ${quote(marker)} "$PWD"`;
	return `exec 3>&1\ntrap ${quote(finish + ' >&3')} 0\neval ${quote(command)} </dev/null`;
}

export function asReceipt(value: unknown, marker: string): Receipt | null {
	const row = value as Record<string, unknown> | null;
	if (!row || typeof row.taskId !== 'string' || !row.taskId) return null;
	const receipt: Receipt = { id: row.taskId, marker };
	for (const key of ['owner_id', 'owner_target', 'owner_endpoint'] as const) {
		if (typeof row[key] === 'string') receipt[key] = row[key];
	}
	return receipt;
}

/** Read the Hub's job result without treating nonzero exit as a transport failure. */
export function jobSnapshot(value: unknown, marker: string): Snapshot | null {
	const job = value as Record<string, any> | null;
	if (!job) return null;
	if (job.status === 'failed') {
		if (job.retryable || job.error?.retryable) return null;
		if (job.error?.code === 'not_found' || /^(unknown job|unknown task(Id)?)\.?$/i.test(job.error ?? '')) {
			return { state: 'lost', notice: 'Команда больше не найдена.' };
		}
		if (!job.job_id || job.error === 'owner_unavailable') return null;
	}
	if (['queued', 'running', 'working', 'input_required', 'awaiting_root'].includes(job.status)) {
		const partial = typeof job.partial === 'string' ? job.partial : '';
		const boundary = partial.indexOf('\n' + marker);
		return {
			state: 'running',
			output: boundary < 0 ? partial : partial.slice(0, boundary),
			waiting: job.status === 'input_required' || job.status === 'awaiting_root',
		};
	}
	if (!['completed', 'failed', 'cancelled'].includes(job.status)) return null;
	const result = job.response?.structuredContent?.result ?? job.result ?? {};
	const stdout = typeof result.stdout === 'string' ? result.stdout : '';
	const stderr = typeof result.stderr === 'string' ? result.stderr : '';
	const boundary = stdout.lastIndexOf('\n' + marker);
	const path = boundary < 0 ? '' : stdout.slice(boundary + marker.length + 1).replace(/\n$/, '');
	const cwd = path.startsWith('/') ? path : undefined;
	const out = cwd ? stdout.slice(0, boundary) : stdout;
	const output = out && stderr && !out.endsWith('\n') ? out + '\n' + stderr : out + stderr;
	const notice = job.status === 'cancelled' ? 'Команда остановлена.'
		: result.timed_out ? 'Время выполнения истекло.'
		: job.status === 'failed' ? (typeof job.error === 'string' ? job.error : job.error?.message ?? 'Команда не выполнена.')
		: result.returncode ? `Код выхода: ${result.returncode}.`
		: undefined;
	return { state: 'done', output, cwd, notice };
}

/** A job repeats its previous output on each read. A rolling preview can omit its head. */
export function appendSnapshot(previous: string, next: string, done: boolean) {
	if (!next || next === previous || (!done && previous.endsWith(next))) return '';
	if (next.startsWith(previous)) return next.slice(previous.length);
	const tail = next.replace(/^…\n?/, '');
	for (let length = Math.min(previous.length, tail.length, 4096); length > 0; length--) {
		if (previous.endsWith(tail.slice(0, length))) return tail.slice(length);
	}
	return previous ? '\n' + tail : tail;
}

/** Command output is text, not a trusted PTY control stream. */
export function terminalText(text: string) {
	return text.replace(/\r\n/g, '\n').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '');
}
