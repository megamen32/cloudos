import assert from 'node:assert/strict';
import test from 'node:test';
import { controllerLabel, screenPoint, screenState } from './screen.ts';

test('края снимка и поля при разных пропорциях окна', () => {
	const frame = { width: 1200, height: 800 };
	const wide = { left: 10, top: 20, width: 800, height: 400 };
	const narrow = { left: 10, top: 20, width: 300, height: 400 };
	for (const [bounds, x, y, expected] of [
		[wide, 110, 20, { x: 0, y: 0 }],
		[wide, 109, 20, null],
		[wide, 710, 419, null],
		[wide, 709.99, 419.99, { x: 1199, y: 799 }],
		[narrow, 160, 219.99, { x: 600, y: 399 }],
		[narrow, 160, 119.99, null],
		[narrow, 160, 320, null],
		[narrow, NaN, 160, null],
		[{ ...narrow, width: 0 }, 160, 160, null],
	] as const) {
		assert.deepEqual(screenPoint({ x, y }, bounds, frame), expected);
	}
});

test('чужая мышь и отказ известны только из ответа', () => {
	for (const [input, label, problem] of [
		[{ controller: 'none' }, 'Мышь свободна', null],
		[{ controller: 'you' }, 'Управляете вы', null],
		[{ controller: 'person' }, 'Управляет другой человек', null],
		[{ controller: 'agent' }, 'Управляет агент', null],
		[{ controller: 'none', problem: 'asleep_or_locked' }, 'Мышь свободна', 'Разбудите и разблокируйте машину. Такой экран нельзя снять.'],
		[{ controller: 'none', problem: 'screen_permission' }, 'Мышь свободна', 'Разрешите запись экрана на самой машине.'],
	] as const) {
		const state = screenState(input);
		assert.ok(state);
		assert.equal(controllerLabel(state.controller), label);
		assert.equal(state.problem, problem);
	}
	assert.equal(screenState({ controller: 'somebody' }), null);
	assert.equal(screenState({}), null);
});

test('только ограниченный по размеру JPEG или PNG, привязанный к кадру', () => {
	const valid = { id: 'opaque-frame-1', mime: 'image/jpeg', data: 'AAAA', width: 1200, height: 800 };
	for (const [frame, accepted] of [
		[valid, true],
		[{ ...valid, mime: 'image/png' }, true],
		[{ ...valid, mime: 'image/svg+xml' }, false],
		[{ ...valid, data: 'https://example.test' }, false],
		[{ ...valid, data: 'A'.repeat(8 * 1024 * 1024 + 4) }, false],
		[{ ...valid, id: '' }, false],
		[{ ...valid, height: 0 }, false],
		[{ ...valid, width: 16_384, height: 16_384 }, false],
	] as const) {
		const state = screenState({ controller: 'agent', frame });
		assert.equal(Boolean(state?.frame), accepted);
		if (accepted) assert.equal(state?.frame?.src, `data:${frame.mime};base64,${frame.data}`);
	}
	assert.equal(screenState({ controller: 'none', problem: 'offline', frame: valid })?.frame, null);
});
