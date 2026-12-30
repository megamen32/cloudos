import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	addSite, appTitle, destination, dockOrder, exposedURL, mergeSites, modeOf, moveDock, pageMetadata,
	parseSites, portNumber, siteID, webURL, withoutSite, type AppID, type Sites,
} from './registry.ts';

test('адрес сайта или порт', () => {
	for (const [input, expected] of [
		[' example.test/doc ', { url: 'https://example.test/doc' }],
		['example.test:8080/a', { url: 'https://example.test:8080/a' }],
		['http://127.0.0.1:8080/a?q=1#heading', { port: 8080, path: '/a?q=1#heading' }],
		['http://[::1]:8000/', { port: 8000, path: '/' }],
		['localhost:9200', { port: 9200, path: '/' }],
		[':49152/admin', { port: 49152, path: '/admin' }],
		[':65536', null], ['', null], ['javascript:alert(1)', null],
		['https://user:pass@example.test/', null], ['https:///', null],
	] as const) assert.deepEqual(destination(input), expected, input);
	for (const [input, expected] of [['1', 1], ['65535', 65535], ['0', null], ['-1', null], ['1e4', null]] as const) {
		assert.equal(portNumber(input), expected, input);
	}
	for (const [input, base, expected] of [
		['../logo.svg', 'https://example.test/docs/', 'https://example.test/logo.svg'],
		['file:///tmp/archive', undefined, null], [null, undefined, null],
	] as const) assert.equal(webURL(input, base)?.href ?? null, expected);
});

test('публикация сохраняет происхождение и путь выданной ссылки', () => {
	for (const [link, path, expected] of [
		['https://example.test/r/', '/settings?q=1#top', 'https://example.test/r/settings?q=1#top'],
		['https://example.test/token/', '//other.test/a', 'https://example.test/token//other.test/a'],
		['https://example.test/r?t=2', '/?q=1', 'https://example.test/r/?t=2&q=1'],
		['http://example.test/', '/', null],
		['https://example.test/', 'https://other.test/', null],
	] as const) assert.equal(exposedURL(link, path), expected, path);
});

const url = 'https://example.test/';
const id = siteID(url);
const other = siteID('https://other.test/');
const site = { url, title: 'Документы', icon: url + 'icon.svg', mode: 'local' as const };
const sites: Sites = { [id]: site };

test('метаданные берутся с открытой страницы, а дубликат не добавляется', () => {
	for (const [input, expected] of [
		[{ url, title: ' Документы  сайта ', icon: '/icon.svg' }, { url, title: 'Документы сайта', icon: site.icon }],
		[{ url, icon: 'data:image/png;base64,AAAA' }, { url, title: 'example.test', icon: 'data:image/png;base64,AAAA' }],
		[{ url, icon: 'data:image/svg+xml,bad' }, { url, title: 'example.test', icon: null }],
		[{ url: 'file:///tmp' }, null], [undefined, null],
	] as const) assert.deepEqual(pageMetadata(input), expected);

	for (const [input, expected] of [['local', 'local'], ['dom', 'dom'], ['screen', 'screen'], ['pixels', null]] as const) {
		assert.equal(modeOf(input), expected);
	}
	assert.equal(addSite(sites, { ...site, title: 'Не менять' }, 'dom'), sites);
	assert.deepEqual(addSite({}, site, 'local'), sites);
	assert.deepEqual(parseSites({ fake: site, [id]: { ...site, mode: 'unknown' } }), sites);
	assert.deepEqual(withoutSite(sites, id), {});
	assert.equal(withoutSite(sites, other), sites);
});

test('порядок корректируется после добавления или удаления', () => {
	assert.deepEqual(dockOrder([id, id, 'removed', 'terminal'], sites), [id, 'terminal', 'browser', 'wallpapers', 'settings']);
	assert.deepEqual(dockOrder([id], {}), ['browser', 'terminal', 'wallpapers', 'settings']);
	const order: AppID[] = ['browser', id, 'terminal'];
	for (const [item, offset, expected] of [
		[id, -1, [id, 'browser', 'terminal']],
		[id, 1, ['browser', 'terminal', id]],
		['browser', -1, order], ['settings', 1, order],
	] as const) assert.deepEqual(moveDock(order, item, offset), expected);
});

test('поиск файлов виден первым, пока человек не менял порядок', () => {
	const search: Sites = { ...sites, [other]: { ...site, url: 'https://other.test/', title: 'GrepMesh' } };
	for (const [order, expected] of [
		[null, [other, 'browser', 'terminal', 'wallpapers', 'settings', id]],
		[['terminal', id, other], ['terminal', id, other, 'browser', 'wallpapers', 'settings']],
	] satisfies [string[] | null, AppID[]][]) assert.deepEqual(dockOrder(order, search), expected);
	for (const [input, expected] of [['GrepMesh', 'Найти файл'], ['Документы', 'Документы']]) {
		assert.equal(appTitle(input), expected);
	}
});

test('добавление на двух столах и удаление с одного не теряются при слиянии', () => {
	const remote = { [other]: { ...site, url: 'https://other.test/' } };
	assert.deepEqual(mergeSites({}, sites, remote), { ...remote, ...sites });
	assert.deepEqual(mergeSites(sites, {}, { ...sites, ...remote }), remote);
});
