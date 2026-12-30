import assert from 'node:assert/strict';
import { test } from 'node:test';
import { atSide, candidates, compactPanes, updateLayout, visibleWindows } from '../src/components/Desktop/Window/layout.ts';

const normal = { x: 40, y: 70, width: 650, height: 380 };
const empty = { order: [], windows: {}, split: 0.5 };
const openA = { type: 'open', id: 'a', floating: normal };
const openB = { type: 'open', id: 'b', floating: normal };
const leftA = { type: 'place', id: 'a', placement: 'left' };
const rightB = { type: 'place', id: 'b', placement: 'right' };
const minimizeA = { type: 'minimize', id: 'a' };
const closeA = { type: 'close', id: 'a' };
const moveDivider = { type: 'split', ratio: 0.62 };
const maximizeA = { type: 'place', id: 'a', placement: 'maximized' };
const restoreA = { type: 'place', id: 'a', placement: 'floating' };

for (const [name, actions, expected] of [
	['open and focus', [openA, openB, { type: 'focus', id: 'a' }], ['open', 'floating', ['b', 'a'], 'b,c', 0.5]],
	['minimize; next window is visible', [openB, openA, minimizeA], ['minimized', 'floating', ['b'], 'b,c', 0.5]],
	['restore from Dock', [openB, openA, minimizeA, openA], ['open', 'floating', ['b', 'a'], 'b,c', 0.5]],
	['form the pair and shift the divider', [openA, leftA, rightB, moveDivider], ['open', 'left', ['a', 'b'], 'b,c', 0.62]],
	['return to the same side from Dock', [openA, leftA, rightB, moveDivider, minimizeA, openA], ['open', 'left', ['b', 'a'], 'b,c', 0.62]],
	['restore to floating if the side is occupied', [openA, leftA, minimizeA, { ...leftA, id: 'b' }, openA], ['open', 'floating', ['b', 'a'], 'b,c', 0.5]],
	['replace an occupied side', [openA, leftA, { ...leftA, id: 'b' }], ['open', 'floating', ['a', 'b'], 'b,c', 0.5]],
	['maximize and restore original geometry', [openA, leftA, maximizeA, restoreA], ['open', 'floating', ['a'], 'b,c', 0.5]],
	['reopen a closed window', [openA, closeA, openA], ['open', 'floating', ['a'], 'b,c', 0.5]],
	['put open and minimized ahead of closed apps', [openA, openB, { type: 'open', id: 'c' }, { type: 'minimize', id: 'c' }], ['open', 'floating', ['a', 'b'], 'c,b', 0.5]],
]) {
	test(name, () => {
		const layout = actions.reduce(updateLayout, empty);
		const saved = JSON.parse(JSON.stringify(layout));
		const groups = candidates(saved, ['a', 'b', 'c'], 'a');
		assert.deepEqual(
			[saved.windows.a.status, saved.windows.a.placement, visibleWindows(saved), [...groups.open, ...groups.other].join(','), saved.split],
			expected,
		);
		assert.deepEqual(saved.windows.a.floating, normal);
		assert.deepEqual(empty, { order: [], windows: {}, split: 0.5 });
	});
}

test('forming the pair puts both halves above unrelated windows', () => {
	const layout = [openA, leftA, { type: 'open', id: 'c' }, rightB].reduce(updateLayout, empty);
	assert.deepEqual(visibleWindows(layout), ['c', 'a', 'b']);
	assert.equal(atSide(layout, 'left'), 'a');
	assert.equal(atSide(layout, 'right'), 'b');
});

test('compact panes only follow the foreground pair or picker', () => {
	const paired = [leftA, rightB, { type: 'open', id: 'c' }].reduce(updateLayout, empty);
	const single = updateLayout(paired, minimizeA);
	const picker = { anchor: 'b', side: 'left' };
	for (const [layout, active, picking, expected] of [
		[paired, 'a', null, ['a', 'b']],
		[paired, 'b', null, ['a', 'b']],
		[paired, 'c', null, []],
		[single, 'b', null, []],
		[single, 'b', picker, ['b']],
		[single, 'c', picker, []],
	]) assert.deepEqual(compactPanes(layout, active, picking), expected);
});

test('the picker separates running windows from launchable apps', () => {
	const layout = [openA, openB, { type: 'open', id: 'c' }, { type: 'minimize', id: 'b' },
		{ type: 'close', id: 'c' }].reduce(updateLayout, empty);
	assert.deepEqual(candidates(layout, ['a', 'b', 'c', 'd'], 'a'), { open: ['b'], other: ['c', 'd'] });
});
