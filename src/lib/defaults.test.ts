import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addressWithDefault, decodeDefaults, parseDefaults, seedDefaultApps } from './defaults.ts';

test('optional desk defaults are safe and normalized', () => {
	for (const [input, expected] of [
		[null, null], ['{broken', null], ['[]', null],
		['{"hub":"javascript:bad","browser":"javascript:bad","assistant":8,"apps":[{"title":"bad","url":"file:///x"}]}', { hub: '', browser: '', assistant: '', apps: [] }],
		['{"assistant":"https://assistant.example/v1.js"}', { hub: '', browser: '', assistant: '', apps: [] }],
		['{"assistant":"http://assistant.example/v1.js?project=desk"}', { hub: '', browser: '', assistant: '', apps: [] }],
		['{"hub":"https://hub.example","browser":"https://browser.example","assistant":"https://assistant.example/v1.js?project=desk","apps":[{"title":"Search","url":"https://search.example","icon":"https://search.example/icon.svg"}]}', { hub: 'https://hub.example/', browser: 'https://browser.example/', assistant: 'https://assistant.example/v1.js?project=desk', apps: [{ title: 'Search', url: 'https://search.example/', icon: 'https://search.example/icon.svg' }] }],
	] as const) assert.deepEqual(decodeDefaults(input), expected);
	assert.equal(parseDefaults('not an object'), null);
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
