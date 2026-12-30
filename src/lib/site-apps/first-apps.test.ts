import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chosenPages, knownAddresses, offerRows, type OfferRow } from './first-apps.ts';
import { siteID, type Sites } from './registry.ts';

const hub = 'https://hub.example';
const mesh = { url: 'https://mesh.example/', title: 'GrepMesh', icon: null };
const herder = { url: 'https://herder.example/app', title: 'Agent Herder', icon: null };

test('адреса первых приложений: что назвал BezHands, то и стоит', () => {
	const cards = [
		{ server_id: 'shell:one', name: 'one', meta: { hostname: 'one' } },
		{ server_id: 'mcp:1', name: 'GrepMesh via one', meta: { command: 'npx', web_url: 'https://mesh.example/' } },
		{ server_id: 'mcp:2', label: 'agent-herder', meta: { web_url: ' javascript:alert(1)' } },
	];
	for (const [input, own, expected] of [
		[cards, hub, { grepmesh: 'https://mesh.example/', bezhands: 'https://hub.example/' }],
		[[{ name: 'herder', meta: { web_url: 'https://user:pw@herder.example/' } }], hub, { bezhands: 'https://hub.example/' }],
		[[{ name: 'herder', meta: { url: 'https://herder.example/mcp' } }], hub, { bezhands: 'https://hub.example/' }],
		[[], ' http://127.0.0.1:9000/ ', { bezhands: 'http://127.0.0.1:9000/' }],
		[null, 'file:///tmp', {}], [[{ name: 'mesh' }], hub, { bezhands: 'https://hub.example/' }],
		['nope', hub, { bezhands: 'https://hub.example/' }],
	] as const) assert.deepEqual(knownAddresses(input, own), expected);

	const rows = offerRows({ bezhands: 'https://hub.example/' });
	assert.deepEqual(rows.map(({ key, address }) => [key, address]), [
		['grepmesh', ''], ['herder', ''], ['bezhands', 'https://hub.example/'],
	]);
	assert.deepEqual(offerRows({ herder: herder.url })[1], { key: 'herder', title: 'Agent Herder', picked: true, address: herder.url });
});

test('предложение ставит только отмеченные с адресом и не дублирует то, что уже на столе', () => {
	const sites: Sites = { [siteID(mesh.url)]: { ...mesh, mode: 'local' } };
	const row = (key: OfferRow['key'], title: string, picked = true, address = 'https://a.example/') => ({ key, title, picked, address });
	for (const [input, expected] of [
		[[row('grepmesh', 'GrepMesh', false), row('herder', 'Agent Herder', false)], { pages: [], missing: [] }],
		[[row('herder', 'Agent Herder', true, herder.url)], { pages: [herder], missing: [] }],
		[[row('herder', 'Agent Herder', true, ' ' + herder.url + ' ')], { pages: [herder], missing: [] }],
		[[row('herder', 'Agent Herder', true, 'ftp://herder.example/')], { pages: [], missing: ['Agent Herder'] }],
		[[row('herder', 'Agent Herder', true, '')], { pages: [], missing: ['Agent Herder'] }],
		[[row('grepmesh', 'GrepMesh', true, mesh.url), row('herder', 'Agent Herder', true, herder.url)], { pages: [herder], missing: [] }],
	] as const) {
		const { pages, missing } = chosenPages(input as OfferRow[], sites);
		assert.deepEqual(pages, expected.pages);
		assert.deepEqual(missing, expected.missing);
	}
});
