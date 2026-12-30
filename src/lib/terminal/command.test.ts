import { deepEqual, equal } from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { appendSnapshot, asReceipt, jobSnapshot, recall, shellCommand, terminalText } from './command.ts';

const MARKER = '__CLOUD_OS_CWD_TEST__';
const complete = (stdout: string, stderr = '', returncode = 0) => ({
	status: 'completed',
	response: { structuredContent: { result: { stdout, stderr, returncode } } },
});

test('ход по истории сохраняет ещё не отправленный черновик', () => {
	const history = ['cd /', 'ls'];
	for (const [cursor, step, expected] of [
		[null, -1, { cursor: 1, text: 'ls' }],
		[1, -1, { cursor: 0, text: 'cd /' }],
		[0, -1, { cursor: 0, text: 'cd /' }],
		[1, 1, { cursor: null, text: 'черновик' }],
	] as const) {
		deepEqual(recall(history, cursor, 'черновик', step), expected);
	}
	deepEqual(recall([], null, 'текст', -1), { cursor: null, text: 'текст' });
});

test('текущую папку сообщает тот же shell, где шла команда', () => {
	for (const [code, output, status] of [
		["cd / && printf '%s' \"a'b\"", "a'b", 0],
		['cd / && false', '', 1],
		['cd /; exit 7', '', 7],
	] as const) {
		const run = spawnSync('sh', ['-c', shellCommand(code, MARKER)], { encoding: 'utf8' });
		equal(run.status, status);
		equal(run.stdout, output + '\n' + MARKER + '/\n');
	}
});

test('рабочая папка не попадает в пользовательский перенаправленный вывод', () => {
	const dir = mkdtempSync(join(tmpdir(), 'cloudos-terminal-'));
	try {
		const output = join(dir, 'output.txt');
		const run = spawnSync('sh', ['-c', shellCommand(`exec > '${output}'; printf expected`, MARKER)], { encoding: 'utf8' });
		equal(run.status, 0);
		equal(readFileSync(output, 'utf8'), 'expected');
		equal(run.stdout, `\n${MARKER}${process.cwd()}\n`);
	} finally { rmSync(dir, { recursive: true, force: true }); }
});

test('ответ задачи различает исполнение, остановку и потерю квитанции', () => {
	for (const [input, expected] of [
		[{ status: 'running', partial: 'строка' }, { state: 'running', output: 'строка', waiting: false }],
		[{ status: 'running', partial: 'строка\n' + MARKER + '/tmp\n' },
			{ state: 'running', output: 'строка', waiting: false }],
		[{ status: 'input_required' }, { state: 'running', output: '', waiting: true }],
		[complete('a\n\n' + MARKER + '/tmp/папка\n', 'b', 2),
			{ state: 'done', output: 'a\nb', cwd: '/tmp/папка', notice: 'Код выхода: 2.' }],
		[{ status: 'cancelled' }, { state: 'done', output: '', cwd: undefined, notice: 'Команда остановлена.' }],
		[{ status: 'failed', error: 'unknown job' }, { state: 'lost', notice: 'Команда больше не найдена.' }],
		[{ status: 'failed', error: { code: 'not_found' } }, { state: 'lost', notice: 'Команда больше не найдена.' }],
		[{ status: 'failed', retryable: true, error: { code: 'owner_unavailable' } }, null],
		[{ status: 'failed', job_id: 'job_1', error: 'owner_unavailable' }, null],
		[{ status: 'failed', error: 'Доступ запрещён.' }, null],
		[{ status: 'failed', job_id: 'job_1', error: { message: 'Не удалось запустить.' } },
			{ state: 'done', output: '', cwd: undefined, notice: 'Не удалось запустить.' }],
		[{ status: 'nonsense' }, null],
	] as const) {
		deepEqual(jobSnapshot(input, MARKER), expected);
	}
});

test('квитанция сохраняет только нужные для повторного чтения поля', () => {
	deepEqual(asReceipt({ taskId: 'job_1', owner_id: 'node', other: 'ignored' }, MARKER),
		{ id: 'job_1', owner_id: 'node', marker: MARKER });
	equal(asReceipt({ status: 'working' }, MARKER), null);
});

test('повторный и окончательный вывод дописывают только новые данные', () => {
	for (const [previous, next, done, expected] of [
		['', 'a', false, 'a'],
		['a', 'a', false, ''],
		['a', 'ab', false, 'b'],
		['head\nold\n', '…old\nnew\n', false, 'new\n'],
		['head\nold\nnew\n', 'head\nold\nnew\n', true, ''],
		['one\n', 'one\ntwo\n', true, 'two\n'],
		['one\n', '', true, ''],
	] as const) equal(appendSnapshot(previous, next, done), expected);
	equal(terminalText('\x1b]52;abc\x07a\r\nb\t'), ']52;abca\nb\t');
});
