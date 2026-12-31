import assert from 'node:assert/strict';

const base = process.env.DESKTOP_URL ?? 'http://127.0.0.1:4173/';
async function checkPage(path) {
	const response = await fetch(new URL(path, base));
	assert.equal(response.status, 200, `${path} should be served`);
	const html = await response.text();
	const assets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
		.map(([, asset]) => asset)
		.filter((asset) => asset.startsWith('/') && !asset.startsWith('//'));
	assert.ok(assets.length > 0, `${path} should reference built assets`);
	for (const asset of assets) {
		const loaded = await fetch(new URL(asset, base));
		assert.equal(loaded.status, 200, `asset should be served: ${asset}`);
	}
}

await checkPage('/');
await checkPage('/terminal.html');
const defaults = await fetch(new URL('defaults.json', base));
assert.equal(defaults.status, 200, 'Vite Preview may serve the SPA fallback for an optional file');
assert.match(defaults.headers.get('content-type') ?? '', /text\/html/, 'missing defaults.json must not be a JSON response');
console.log('Vite Preview serves desktop, terminal, and assets; the missing defaults.json falls back harmlessly.');
