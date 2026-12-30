import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assistantAddress, pageAction, readSnapshot, uniqueApp } from './policy.ts';

test('адрес помощника: только скрипт и один проект, без реквизитов доступа', () => {
	for (const [input, expected] of [
		[' https://assistant.example/v1.js?project=desk ', { src: 'https://assistant.example/v1.js', project: 'desk' }],
		['http://127.0.0.1:6100/dev.js?project=desk-1', { src: 'http://127.0.0.1:6100/dev.js', project: 'desk-1' }],
		['', null],
		['http://assistant.example/v1.js?project=desk', null],
		['https://assistant.example/v1.js?project=desk&project=other', null],
		['https://assistant.example/v1.js?project=desk&token=x', null],
		['https://user@assistant.example/v1.js?project=desk', null],
		['https://assistant.example/v1.js?project=desk#x', null],
		['https://assistant.example/widget.js?project=desk', null],
		['https://assistant.example/v1.js?project=', null],
	] as const) {
		const address = assistantAddress(input);
		assert.deepEqual(address && { src: address.src, project: address.project }, expected, input);
	}
});

test('приложение выбирается только по одному точному имени', () => {
	const apps = [{ title: 'Погода', id: 1 }, { title: 'Браузер', id: 2 }, { title: 'Браузер', id: 3 }];
	for (const [name, id] of [[' погОДА ', 1], ['браузер', null], ['погод', null], [null, null]] as const)
		assert.equal(uniqueApp(apps, name)?.id ?? null, id);
});

test('используем только разрешённые действия и номера из снимка', () => {
	const snapshot = '168d03ff-2720-41fb-8aa4-fc310643a78d';
	const raw = { snapshot, nodes: [
		{ target: 1, name: 'Сохранить', role: 'button', actions: ['click', 'eval'], value: 'do not pass' },
		{ target: 2, name: 'Заметка', role: 'textbox', actions: ['type'] },
		{ target: '3', name: 'Не элемент', role: 'button', actions: ['click'] },
	], truncated: true };
	for (const value of [null, {}, { ...raw, snapshot: '' }, { ...raw, nodes: {} }])
		assert.equal(readSnapshot(value), null);
	const seen = readSnapshot(raw)!;
	assert.deepEqual(seen.nodes, [
		{ target: 1, name: 'Сохранить', role: 'button', actions: ['click'] },
		{ target: 2, name: 'Заметка', role: 'textbox', actions: ['type'] },
	]);
	for (const [op, target, text, expected] of [
		['click', 1, 'ignored', { name: 'browser_click', label: 'Сохранить', snapshot, target: 1 }],
		['type', 2, '', { name: 'browser_type', label: 'Заметка', snapshot, target: 2, text: '' }],
		['click', 2, null, null],
		['click', '1', null, null],
		['type', 2, 'x'.repeat(4097), null],
		['type', 2, null, null],
		['type', 3, 'x', null],
	] as const) assert.deepEqual(pageAction(seen, op, target, text), expected);
});
