import { untrack } from 'svelte';
import { connection } from '../../state/connection.svelte.ts';
import { commandTransport } from '../bezhands/terminal.ts';
import { appendSnapshot, MAX_HISTORY, MAX_TRANSCRIPT, terminalText, type Receipt } from './command.ts';

type Running = { receipt: Receipt | null; stopping: boolean; submitting: boolean; preview: string; command: string; operation: string };
type Session = {
	cwd: string;
	running: Running | null;
	history: string[];
	// A bounded replay log for a new view, plus the offset of its first character.
	log: string;
	offset: number;
	error: string;
	readError: string;
	waiting: boolean;
};

const sessions = $state<Record<string, Session>>({});
export const view = $state({ selected: '' });
const reads = new Set<Session>();

$effect.root(() => {
	let signedIn = false;
	$effect(() => {
		if (connection.status === 'ready') {
			signedIn = true;
		} else if (signedIn && connection.status === 'signed_out') {
			signedIn = false;
			untrack(() => {
				view.selected = '';
				for (const [machine, session] of Object.entries(sessions)) {
					session.running = null;
					delete sessions[machine];
				}
				try {
					for (const key of Object.keys(sessionStorage)) {
						if (typeof key === 'string' && key.startsWith('cloudos:terminal:')) sessionStorage.removeItem(key);
					}
				} catch { /* Storage may be disabled. */ }
			});
		}
	});
});

function storageKey(machine: string) {
	return `cloudos:terminal:${machine}`;
}

function recover(machine: string): Pick<Session, 'cwd' | 'running'> {
	try {
		const saved = JSON.parse(sessionStorage.getItem(storageKey(machine)) ?? 'null');
		const receipt = saved?.receipt;
		const pending = typeof saved?.command === 'string' && typeof saved?.operation === 'string';
		return {
			cwd: typeof saved?.cwd === 'string' ? saved.cwd : '',
			running: (pending || (typeof receipt?.id === 'string' && typeof receipt.marker === 'string'))
				? { receipt: receipt ?? null, stopping: false, submitting: false, preview: '', command: saved.command ?? '', operation: saved.operation ?? '' } : null,
		};
	} catch {
		return { cwd: '', running: null };
	}
}

function save(machine: string, session: Session) {
	try {
		sessionStorage.setItem(storageKey(machine), JSON.stringify({
			cwd: session.cwd,
			receipt: session.running?.receipt ?? null,
			command: session.running?.command ?? null,
			operation: session.running?.operation ?? null,
		}));
	} catch {
		// In private mode the in-memory session still survives window closure.
	}
}

export function sessionFor(machine: string) {
	return sessions[machine];
}

function getSession(machine: string) {
	sessions[machine] ??= {
		...recover(machine), history: [], log: '', offset: 0, error: '', readError: '', waiting: false,
	};
	return sessions[machine];
}

function write(session: Session, value: string) {
	if (!value) return;
	const text = session.log + terminalText(value);
	const cut = Math.max(0, text.length - MAX_TRANSCRIPT);
	session.log = text.slice(cut);
	session.offset += cut;
}

function message(error: unknown) {
	return error instanceof Error ? error.message : 'BezHands не отвечает.';
}

export async function submit(machine: string, command: string) {
	const session = getSession(machine);
	if (!command.trim()) return;
	if (session.running) {
		if (!session.running.receipt && session.running.command) command = session.running.command;
		else return;
	}
	session.running ??= { receipt: null, stopping: false, submitting: false, preview: '', command, operation: crypto.randomUUID() };
	// Read back Svelte's proxy: the assignment returns the raw object.
	const running = session.running;
	if (!running.command) { running.command = command; running.operation = crypto.randomUUID(); }
	running.submitting = true;
	save(machine, session);
	session.error = '';
	session.readError = '';
	session.history = [...session.history, command].slice(-MAX_HISTORY);
	if (session.log && !session.log.endsWith('\n')) write(session, '\n');
	write(session, `$ ${command}\n`);
	try {
		const receipt = await commandTransport.start(machine, running.command, session.cwd, running.operation);
		if (session.running !== running) return;
		running.receipt = receipt;
		running.submitting = false;
		save(machine, session);
		if (running.stopping) await stop(machine);
		await refresh(machine);
	} catch (error) {
		if (session.running !== running) return;
		running.submitting = false;
		session.error = message(error);
	}
}

export async function stop(machine: string) {
	const session = getSession(machine);
	const running = session.running;
	if (!running) return;
	running.stopping = true;
	if (!running.receipt) return;
	try {
		await commandTransport.cancel(running.receipt);
		if (session.running === running) session.error = '';
	} catch (error) {
		if (session.running !== running) return;
		running.stopping = false;
		session.error = message(error);
	}
}

export async function refresh(machine: string) {
	const session = getSession(machine);
	const running = session.running;
	if (!running?.receipt || reads.has(session)) return;
	reads.add(session);
	try {
		const next = await commandTransport.read(running.receipt);
		if (session.running !== running) return;
		session.readError = '';
		if (next.state !== 'lost') {
			const added = appendSnapshot(running.preview, next.output, next.state === 'done');
			write(session, added);
			if (next.state === 'running') running.preview += added;
		}
		if (next.state === 'running') {
			session.waiting = next.waiting;
			return;
		}
		if (next.state === 'done' && next.cwd) session.cwd = next.cwd;
		if (next.notice) {
			if (!session.log.endsWith('\n')) write(session, '\n');
			write(session, next.notice + '\n');
		}
		session.waiting = false;
		session.error = '';
		session.running = null;
		save(machine, session);
	} catch (error) {
		if (session.running === running) session.readError = message(error);
	} finally {
		reads.delete(session);
	}
}
