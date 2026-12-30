import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	execPayload,
	fileTarget,
	httpFailure,
	machinesLabel,
	parseComputers,
	parseExposeUrl,
	parseFileView,
	parseRpcText,
	rpcFailure,
	shellOutput,
	shellTarget,
	toolFailure,
	toolPayload,
	versionVerdict,
} from './mcp.ts';

test('version gate: current and previous work, older asks to update', () => {
	const table: [unknown, string][] = [
		['1279', 'ok'],
		['1278', 'ok'],
		['1280-dev.7', 'ok'],
		['1277', 'update'],
		['900', 'update'],
		['go-dev', 'ok'],
		[undefined, 'ok'],
	];
	for (const [v, kind] of table) assert.equal(versionVerdict(v, 1278).kind, kind, String(v));
});

test('rpc text', () => {
	assert.deepEqual(parseRpcText('{"id":1,"result":{}}', 'application/json'), { id: 1, result: {} });
	const sse = 'event: message\ndata: {"method":"notifications/x"}\n\ndata: {"id":1,"result":{"a":1}}\n\n';
	assert.deepEqual(parseRpcText(sse, 'text/event-stream'), { id: 1, result: { a: 1 } });
	assert.equal(parseRpcText('<html>', 'text/html'), null);
});

test('failure wording', () => {
	const http: [number, string | null][] = [
		[200, null],
		[401, 'auth'],
		[403, 'denied'],
		[502, 'network'],
		[400, 'failed'],
	];
	for (const [status, kind] of http) assert.equal(httpFailure(status)?.kind ?? null, kind, String(status));

	const rpc: [object, string][] = [
		[{ code: -32003, message: 'access profile denies this target' }, 'denied'],
		[{ code: -32601, message: 'unknown tool' }, 'denied'],
		[{ code: -32602, message: 'bad args' }, 'failed'],
	];
	for (const [err, kind] of rpc) assert.equal(rpcFailure(err).kind, kind);

	const tool: [unknown, string | null][] = [
		[{ ok: true, text: 'x' }, null],
		[{ status: 'completed', stdout: 'x' }, null],
		[{ status: 'failed', error: 'expose_service is turned off for this connection' }, 'denied'],
		[{ status: 'failed', error: 'open x: no such file or directory' }, 'missing'],
		[{ status: 'failed', error: 'file already exists: x; use str_replace' }, 'conflict'],
		[{ status: 'failed', error: 'no exact match found; file is empty' }, 'conflict'],
		[{ status: 'failed', error: { message: 'boom' } }, 'failed'],
		[null, null],
	];
	for (const [p, kind] of tool) assert.equal(toolFailure(p)?.kind ?? null, kind, JSON.stringify(p));
});

test('tool payloads', () => {
	assert.deepEqual(toolPayload({ structuredContent: { a: 1 }, content: [] }), { a: 1 });
	assert.deepEqual(toolPayload({ content: [{ type: 'text', text: '{"b":2}' }] }), { b: 2 });
	assert.deepEqual(toolPayload({ content: [{ type: 'text', text: 'plain' }] }), { text: 'plain' });
	assert.deepEqual(execPayload({ status: 'completed', result: { structuredContent: { ok: true, text: 'hi' } } }), {
		ok: true,
		text: 'hi',
	});
	assert.deepEqual(execPayload({ status: 'completed', result: { stdout: 'x' } }), { stdout: 'x' });
	assert.throws(() => execPayload({ status: 'failed', error: 'permission denied by profile' }), /не разрешил/);
	assert.throws(
		() => execPayload({ status: 'completed', result: { isError: true, content: [{ type: 'text', text: 'no such file' }] } }),
		(e: any) => e.kind === 'missing',
	);

	// A refused call stays a failure whatever else the answer carries.
	const refused: [unknown, string][] = [
		[{ isError: true, structuredContent: { status: 'ok' } }, 'failed'],
		[{ isError: true, content: [{ type: 'text', text: '{"status":"ok"}' }] }, 'failed'],
		[{ isError: true, structuredContent: { status: 'ok' }, content: [{ type: 'text', text: 'not permitted' }] }, 'denied'],
	];
	for (const [result, kind] of refused) assert.equal(toolFailure(toolPayload(result))?.kind, kind, JSON.stringify(result));
});

test('computers', () => {
	const got = parseComputers({
		servers: [
			{ server_id: 'hub', name: 'hub' },
			{ server_id: 'shell:b', name: 'b', state: 'offline' },
			{ server_id: 'shell:a', name: 'a', display_name: 'Ноутбук', state: 'online', last_seen: 5 },
		],
	});
	assert.deepEqual(got, [
		{ id: 'shell:a', name: 'Ноутбук', online: true, last_seen: 5 },
		{ id: 'shell:b', name: 'b', online: false, last_seen: '' },
	]);
	assert.deepEqual(parseComputers(null), []);
	for (const [count, short, label] of [
		[0, false, '0 машин на связи'], [1, false, '1 машина на связи'], [2, false, '2 машины на связи'],
		[5, false, '5 машин на связи'], [11, false, '11 машин на связи'], [12, false, '12 машин на связи'],
		[21, false, '21 машина на связи'], [22, true, '22 машины'], [111, false, '111 машин на связи'],
	] as const) assert.equal(machinesLabel(count, short), label);
	assert.equal(fileTarget('shell:a'), 'file:a');
	assert.equal(shellTarget('a'), 'shell:a');
});

test('shell output', () => {
	const table: [unknown, string][] = [
		[{ stdout: 'hi\n', stderr: '', exit_code: 0 }, 'hi'],
		[{ result: { stdout: '', stderr: 'bad\n', exit_code: 2 } }, 'bad\nкод выхода 2'],
		[{ status: 'running' }, 'Команда ещё выполняется.'],
		['text', 'text'],
	];
	for (const [p, want] of table) assert.equal(shellOutput(p), want);
});

test('file view and expose', () => {
	assert.equal(parseFileView({ ok: true, text: 'abc', truncated: false }), 'abc');
	assert.throws(() => parseFileView({ ok: true, text: 'a', truncated: true }));
	assert.throws(() => parseFileView({ ok: true, view: '1:aa|x' }));
	assert.equal(parseExposeUrl({ id: 'e1', url: 'https://p.example/' }), 'https://p.example/');
	assert.throws(() => parseExposeUrl({ id: 'e1' }));
});
