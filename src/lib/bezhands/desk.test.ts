import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	emptyDesk, mergeDesk, parseDesk, parsePlaces, placesOf, planSync, serializeDesk, withPlaces, type Desk,
} from './desk.ts';

const desk = (patch: Partial<Desk>): Desk => ({ ...emptyDesk(), ...patch });

test('parse and serialize round trip; broken text is no desk', () => {
	const d = desk({ rev: 3, wallpaper: 'bay', dock: ['terminal'], layout: { terminal: { x: 1, y: 2, width: 3, height: 4 } } });
	assert.deepEqual(parseDesk(serializeDesk(d)), d);
	assert.equal(serializeDesk(d).includes('\n'), false);
	const table: (string | null)[] = [null, '', '{', '{"v":2,"rev":1}', '{"v":1}'];
	for (const t of table) assert.equal(parseDesk(t), null, String(t));
});

test('merge keeps what this device changed, takes the rest from the file', () => {
	const base = desk({ rev: 1, wallpaper: 'dawn', dock: ['a'] });
	const local = desk({ rev: 1, wallpaper: 'bay', dock: ['a'] });
	const remote = desk({ rev: 2, wallpaper: 'dawn', dock: ['a', 'b'] });
	assert.deepEqual(mergeDesk(base, local, remote), desk({ rev: 2, wallpaper: 'bay', dock: ['a', 'b'] }));
});

test('plan', () => {
	const a = desk({ rev: 1, wallpaper: 'dawn' });
	const a_text = serializeDesk(a);
	const b = desk({ rev: 2, wallpaper: 'grove' });
	const b_text = serializeDesk(b);
	const edited = desk({ rev: 1, wallpaper: 'bay' });
	const table: [string, Desk | null, Desk, string | null, string, number, string | null | undefined][] = [
		// name, base, local, remote text, action, rev of the result, expected text
		['first device creates the file', null, edited, null, 'push', 1, null],
		['new device takes the file', null, edited, a_text, 'pull', 1, undefined],
		['nothing changed', a, a, a_text, 'none', 1, undefined],
		['other device wrote', a, a, b_text, 'pull', 2, undefined],
		['this device wrote', a, edited, a_text, 'push', 2, a_text],
		['both wrote: merge on top of the newer file', a, edited, b_text, 'push', 3, b_text],
		['unreadable file is replaced exactly', a, edited, 'junk', 'push', 1, 'junk'],
	];
	for (const [name, base, local, remote, action, rev, expected] of table) {
		const plan = planSync(base, local, remote);
		assert.equal(plan.action, action, name);
		assert.equal(plan.desk.rev, rev, name);
		if (plan.action === 'push') assert.equal(plan.expected, expected, name);
	}
	const both = planSync(a, edited, b_text);
	assert.equal(both.desk.wallpaper, 'bay');
});

test('joining an existing desk preserves sites added before connecting', () => {
	const url = 'https://example.test/';
	const sites = { ['site:' + url]: { url, title: 'Документы', icon: null, mode: 'local' as const } };
	const remote = desk({ rev: 3, dock: ['settings', 'browser'] });
	const expected = serializeDesk(remote);
	assert.deepEqual(planSync(null, desk({ sites }), expected), {
		action: 'push', desk: { ...remote, sites, rev: 4 }, expected,
	});
});

test('until the first sync the file is the truth and edits since choosing the machine stay', () => {
	const a = desk({ rev: 1, wallpaper: 'dawn', theme: { scheme: 'light', primaryColor: 'blue' } });
	const a_text = serializeDesk(a);
	const edited = desk({ wallpaper: 'bay', theme: a.theme });
	const other = desk({ rev: 2, wallpaper: 'dawn', theme: { scheme: 'dark', primaryColor: 'orange' } });
	const table: [string, Desk, string, string, string][] = [
		// name, local, remote text, action, wallpaper of the result
		['no edit: take the file', desk({ wallpaper: 'dawn', theme: a.theme }), serializeDesk(other), 'pull', 'dawn'],
		['edit: keep it, the rest comes from the file', edited, serializeDesk(other), 'push', 'bay'],
		['edit over an unchanged file', edited, a_text, 'push', 'bay'],
	];
	for (const [name, local, remote, action, wallpaper] of table) {
		const plan = planSync(a, local, remote, false);
		assert.equal(plan.action, action, name);
		assert.equal(plan.desk.wallpaper, wallpaper, name);
	}
	assert.deepEqual(planSync(a, edited, serializeDesk(other), false).desk.theme, other.theme);
});

test('window places: the desk moves the windows it knows, the rest keep theirs', () => {
	const layout = {
		order: ['a', 'b'],
		windows: {
			a: { status: 'open', placement: 'floating', floating: { x: 1, y: 2, width: 300, height: 200 } },
			b: { status: 'open', placement: 'left' },
		},
		split: 0.5,
	};
	assert.deepEqual(placesOf(layout), { a: { x: 1, y: 2, width: 300, height: 200 } });
	const moved = withPlaces(layout, { a: { x: 9, y: 8, width: 30, height: 20 }, c: { x: 0, y: 0, width: 10, height: 10 } });
	assert.deepEqual(moved.windows.a, { status: 'open', placement: 'floating', floating: { x: 9, y: 8, width: 30, height: 20 } });
	assert.deepEqual(moved.windows.c, { status: 'closed', placement: 'floating', floating: { x: 0, y: 0, width: 10, height: 10 } });
	assert.deepEqual(moved.windows.b, layout.windows.b);
	assert.equal(layout.windows.a.floating.x, 1, 'the layout passed in stays as it was');
	assert.equal(withPlaces(moved, placesOf(moved)), moved, 'same places, same layout');

	const table: [unknown, Record<string, unknown>][] = [
		[null, {}],
		[{ a: { x: 1, y: 2, width: 3, height: 4 } }, { a: { x: 1, y: 2, width: 3, height: 4 } }],
		[{ a: { x: 1, y: 2, width: 0, height: 4 } }, {}],
		[{ a: { x: '1', y: 2, width: 3, height: 4 } }, {}],
		[{ a: null, b: 5 }, {}],
	];
	for (const [raw, want] of table) assert.deepEqual(parsePlaces(raw), want, JSON.stringify(raw));
});
