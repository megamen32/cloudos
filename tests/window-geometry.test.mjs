import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	fitRect, initialRect, moveRect, placedRect, resizeRect, snapAt, splitAt,
} from '../src/components/Desktop/Window/geometry.ts';

const desk = { width: 1300, height: 800 };
const phone = { width: 390, height: 670 };
const normal = { x: 200, y: 150, width: 600, height: 400 };
const start = { x: 0, y: 0 };
const pointer = { x: 50, y: 40 };

for (const [edge, expected] of [
	['n', { x: 200, y: 190, width: 600, height: 360 }],
	['ne', { x: 200, y: 190, width: 650, height: 360 }],
	['e', { x: 200, y: 150, width: 650, height: 400 }],
	['se', { x: 200, y: 150, width: 650, height: 440 }],
	['s', { x: 200, y: 150, width: 600, height: 440 }],
	['sw', { x: 250, y: 150, width: 550, height: 440 }],
	['w', { x: 250, y: 150, width: 550, height: 400 }],
	['nw', { x: 250, y: 190, width: 550, height: 360 }],
]) {
	test(`resize from ${edge} keeps the opposite edge fixed`, () => {
		assert.deepEqual(resizeRect(normal, edge, start, pointer, desk), expected);
	});
}

for (const [name, edge, cursor, expected] of [
	['minimum from start', 'nw', { x: 900, y: 900 }, { x: 480, y: 330, width: 320, height: 220 }],
	['minimum from end', 'se', { x: -500, y: -500 }, { x: 200, y: 150, width: 320, height: 220 }],
	['stop at origin', 'nw', { x: -500, y: -500 }, { x: 0, y: 0, width: 800, height: 550 }],
	['stop at desktop end', 'se', { x: 900, y: 900 }, { x: 200, y: 150, width: 1100, height: 650 }],
]) {
	test(name, () => assert.deepEqual(resizeRect(normal, edge, start, cursor, desk), expected));
}

for (const [size, p, expected] of [
	[desk, { x: 8, y: 180 }, 'left'],
	[desk, { x: 1295, y: 180 }, 'right'],
	[desk, { x: 550, y: 0 }, 'maximized'],
	[desk, { x: 4, y: -3 }, 'maximized'],
	[desk, { x: 23, y: 30 }, null],
	[phone, { x: 3, y: 3 }, null],
	[{ width: 760, height: 800 }, { x: 3, y: 40 }, null],
	[{ width: 761, height: 800 }, { x: 3, y: 40 }, 'left'],
]) {
	test(`snap at ${size.width}:${p.x},${p.y}`, () => assert.equal(snapAt(p, size), expected));
}

for (const [placement, size, ratio, expected] of [
	['left', desk, 0.5, { x: 8, y: 8, width: 638, height: 784 }],
	['right', desk, 0.5, { x: 654, y: 8, width: 638, height: 784 }],
	['left', desk, 0.6, { x: 8, y: 8, width: 768, height: 784 }],
	['right', desk, 0.6, { x: 784, y: 8, width: 508, height: 784 }],
	['maximized', desk, 0.5, { x: 8, y: 8, width: 1284, height: 784 }],
	['maximized', phone, 0.5, { x: 0, y: 0, ...phone }],
	['left', phone, 0.62, { x: 0, y: 0, width: 390, height: 333 }],
	['right', phone, 0.62, { x: 0, y: 337, width: 390, height: 333 }],
]) {
	test(`place ${placement} at ${size.width}, split ${ratio}`, () => {
		assert.deepEqual(placedRect(placement, size, ratio), expected);
	});
}

for (const [x, width, expected] of [
	[0, 1300, 0.28],
	[1300, 1300, 0.72],
	[780, 1300, 0.6],
	[0, 800, 0.415],
	[390, 390, 0.5],
]) {
	test(`split at ${x} in ${width}`, () => assert.equal(splitAt(x, { width, height: 800 }), expected));
}

for (const [name, from, grab, p, expected] of [
	['drag a floating window', normal, { x: 500, y: 164 }, { x: 650, y: 244 }, { ...normal, x: 350, y: 230 }],
	['drag out of maximized', placedRect('maximized', desk, 0.5), { x: 650, y: 20 }, { x: 750, y: 170 }, { ...normal, x: 450, y: 158 }],
	['drag out of the left half', placedRect('left', desk, 0.5), { x: 327, y: 18 }, { x: 450, y: 210 }, { ...normal, x: 150, y: 200 }],
	['drag beyond the desktop', normal, { x: 500, y: 164 }, { x: 1400, y: -10 }, { ...normal, x: 700, y: 0 }],
]) {
	test(name, () => assert.deepEqual(moveRect(from, normal, grab, p, desk), expected));
}

test('fitting to a smaller desk does not overwrite the saved rectangle', () => {
	const saved = Object.freeze({ x: 300, y: 180, width: 800, height: 600 });
	assert.deepEqual(fitRect(saved, { width: 770, height: 550 }), { x: 0, y: 0, width: 770, height: 550 });
	assert.deepEqual(fitRect(saved, desk), saved);
	assert.deepEqual(initialRect({ width: 200, height: 100 }, desk, 0), { x: 510, y: 233, width: 320, height: 220 });
});
