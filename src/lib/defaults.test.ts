import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeDefaults, parseDefaults } from './defaults.ts';

test('optional desk defaults are safe and normalized', () => {
	for (const [input, expected] of [
		[null, null], ['{broken', null], ['[]', null],
		['{"hub":"javascript:bad","browser":"javascript:bad","assistant":8,"apps":[{"title":"bad","url":"file:///x"}]}', { hub: '', browser: '', assistant: '', apps: [] }],
		['{"hub":"https://hub.example","browser":"https://browser.example","assistant":"https://assistant.example/v1.js?project=desk","apps":[{"title":"Search","url":"https://search.example","icon":"https://search.example/icon.svg"}]}', { hub: 'https://hub.example/', browser: 'https://browser.example/', assistant: 'https://assistant.example/v1.js?project=desk', apps: [{ title: 'Search', url: 'https://search.example/', icon: 'https://search.example/icon.svg' }] }],
	] as const) assert.deepEqual(decodeDefaults(input), expected);
	assert.equal(parseDefaults('not an object'), null);
});
