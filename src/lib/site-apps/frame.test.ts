import { test } from 'node:test';
import assert from 'node:assert/strict';
import { browserEndpoint, frameEvent, protocol, viewerURL } from './frame.ts';

test('проверяем адрес исполнителя и параметры окна', () => {
	for (const [input, expected] of [
		['https://browser.example/test', 'https://browser.example/test'],
		['http://localhost:6200', 'http://localhost:6200/'],
		['http://browser.example/', null],
		['https://browser.example/#capability', null],
		['https://browser.example/?embed=example', null],
	] as const) assert.equal(browserEndpoint(input)?.href ?? null, expected);
	const entry = new URL(viewerURL(new URL('https://browser.example/'), 'https://desk.example', 'scope'));
	assert.equal(entry.origin, 'https://browser.example');
	assert.equal(entry.searchParams.get('embed'), 'https://desk.example');
	assert.equal(entry.searchParams.get('instance'), 'scope');
	const page = new URL(viewerURL(new URL('https://browser.example/'), 'https://desk.example', 'scope', 'https://site.example/a?b=1'));
	assert.equal(page.searchParams.get('url'), 'https://site.example/a?b=1');
	assert.equal(new URL(viewerURL(new URL('https://browser.example/'), 'https://desk.example', 'scope')).searchParams.get('url'), null);
});

test('сообщения привязаны к экземпляру окна', () => {
	const identity = { protocol, instance: 'scope' };
	for (const [input, expected] of [
		[{ ...identity, type: 'ready' }, { type: 'ready' }],
		[{ ...identity, type: 'focus' }, { type: 'focus' }],
		[{ ...identity, type: 'ready', instance: 'other' }, null],
		[{ ...identity, type: 'origin', origin: 'https://remote.example' }, { type: 'origin', origin: 'https://remote.example' }],
		[{ ...identity, type: 'origin', origin: 'https://remote.example/path' }, null],
		[{ ...identity, type: 'state', mode: 'screen' }, null],
		[
			{ ...identity, type: 'state', mode: 'screen', loading: false, page: { url: 'https://example.test/' }, modes: ['local', 'dom', 'unknown'] },
			{ type: 'state', state: { mode: 'screen', loading: false, page: { url: 'https://example.test/', title: 'example.test', icon: null }, modes: ['local', 'dom'], tools: false } },
		],
	] as const) assert.deepEqual(frameEvent(input, 'scope'), expected);
});
