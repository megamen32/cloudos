import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressWithDefault, decodeDefaults, parseDefaults, readSetupLink, seedDefaultApps, setupLink } from './defaults.ts';

test('optional desk defaults are safe and normalized', () => {
	for (const [input, expected] of [
		[null, null], ['{broken', null], ['[]', null],
		['{"hub":"javascript:bad","browser":"javascript:bad","assistant":8,"apps":[{"title":"bad","url":"file:///x"}]}', { hub: '', browser: '', assistant: '', apps: [] }],
		['{"assistant":"https://assistant.example/v1.js"}', { hub: '', browser: '', assistant: '', apps: [] }],
		['{"assistant":"http://assistant.example/v1.js?project=desk"}', { hub: '', browser: '', assistant: '', apps: [] }],
		['{"hub":"https://hub.example","browser":"https://browser.example","assistant":"https://assistant.example/v1.js?project=desk","apps":[{"title":"Search","url":"https://search.example","icon":"https://search.example/icon.svg"}]}', { hub: 'https://hub.example', browser: 'https://browser.example/', assistant: 'https://assistant.example/v1.js?project=desk', apps: [{ title: 'Search', url: 'https://search.example/', icon: 'https://search.example/icon.svg' }] }],
	] as const) assert.deepEqual(decodeDefaults(input), expected);
	assert.equal(parseDefaults('not an object'), null);
});

test('setup fragments are consumed separately from ordinary fragments', () => {
	const desk = 'https://desk.example/?view=desk';
	const payload = (text: string) => Buffer.from(text).toString('base64url');
	const valid = { hub: 'https://hub.example:8443', browser: '', assistant: '', apps: [] };
	for (const [fragment, expected] of [
		['', null], ['#section', null], ['#notsetup=abc', null],
		['#setup=', { clean: desk, defaults: null }],
		['#setup=%20', { clean: desk, defaults: null }],
		['#setup=abc=', { clean: desk, defaults: null }],
		['#setup=_w', { clean: desk, defaults: null }],
		['#setup=' + payload('{invalid'), { clean: desk, defaults: null }],
		['#setup=' + payload('{"hub":"javascript:bad"}'), { clean: desk, defaults: null }],
		['#setup=' + payload('{"hub":"hub.example:8443/a/"}'), { clean: desk, defaults: valid }],
	] as const) assert.deepEqual(readSetupLink(desk + fragment), expected, fragment);
});

test('setup links round-trip addresses and Unicode app names, without OAuth state', () => {
	const defaults = {
		hub: 'https://hub.example',
		browser: 'https://browser.example/',
		assistant: 'https://assistant.example/v1.js?project=desk',
		apps: [{ title: 'Найти файл', url: 'https://search.example/', icon: null }],
	};
	const href = 'https://desk.example/sub/?code=discard&state=discard#old';
	assert.equal(setupLink(href, { ...defaults, hub: '' }), null);
	const input = { ...defaults, access_token: 'discard', client_id: 'discard', verifier: 'discard' };
	const link = setupLink(href, input)!;
	assert.match(link, /^https:\/\/desk\.example\/sub\/#setup=[A-Za-z0-9_-]+$/);
	const json = Buffer.from(link.split('#setup=')[1], 'base64url').toString('utf-8');
	assert.deepEqual(JSON.parse(json), defaults);
	assert.deepEqual(readSetupLink(link), { clean: 'https://desk.example/sub/', defaults });
});

test('only non-empty saved addresses override defaults', () => {
	for (const [saved, fallback, expected] of [
		[null, '', ''],
		[null, 'default', 'default'],
		['', 'default', 'default'],
		['  ', 'default', 'default'],
		['chosen', 'default', 'chosen'],
	] as const) assert.equal(addressWithDefault(saved, fallback), expected);
});

test('apps seed once without replacing existing app settings', () => {
	const url = 'https://search.example/';
	const app = { title: 'Search', url, icon: null };
	const id = `site:${url}`;
	const existing = { [id]: { ...app, title: 'My search', mode: 'local' as const } };
	for (const [sites, installed, apps, expected] of [
		[{}, false, [], null],
		[{}, false, [app], { [id]: { ...app, mode: 'dom' } }],
		[existing, false, [app], existing],
		[{}, true, [app], null],
	] as const) assert.deepEqual(seedDefaultApps(sites, installed, [...apps]), expected);
});
