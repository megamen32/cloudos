import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	authorizeUrl,
	base64url,
	cleanHref,
	codeGrant,
	needsRefresh,
	parseCallback,
	parseTokens,
	redirectUriOf,
	refreshAnswer,
	refreshGrant,
	resourceOf,
} from './oauth.ts';

const client = { hub: 'https://hub.example/', redirect_uri: 'https://os.example/', client_id: 'c1' };
const pending = { state: 's1', verifier: 'v1', hub: client.hub, redirect_uri: client.redirect_uri };

test('resource and redirect', () => {
	const table: [string, string, string][] = [
		['https://hub.example/', 'https://os.example/desk/?a=1#x', 'https://os.example/desk/'],
		['https://hub.example', 'https://os.example/', 'https://os.example/'],
	];
	for (const [hub, href, redirect] of table) {
		assert.equal(resourceOf(hub), 'https://hub.example/mcp');
		assert.equal(redirectUriOf(href), redirect);
	}
});

test('authorize url carries PKCE, state and resource', () => {
	const url = new URL(authorizeUrl(client, pending, 'ch'));
	assert.equal(url.origin + url.pathname, 'https://hub.example/oauth/authorize');
	const q = url.searchParams;
	assert.equal(q.get('response_type'), 'code');
	assert.equal(q.get('code_challenge'), 'ch');
	assert.equal(q.get('code_challenge_method'), 'S256');
	assert.equal(q.get('state'), 's1');
	assert.equal(q.get('redirect_uri'), 'https://os.example/');
	assert.equal(q.get('resource'), 'https://hub.example/mcp');
});

test('callback', () => {
	const table: [string, typeof pending | null, string][] = [
		['https://os.example/', pending, 'none'],
		['https://os.example/?code=k&state=s1', pending, 'code'],
		['https://os.example/?code=k&state=other', pending, 'error'],
		['https://os.example/?code=k&state=s1', null, 'error'],
		['https://os.example/?error=access_denied&state=s1', pending, 'error'],
	];
	for (const [href, p, kind] of table) assert.equal(parseCallback(href, p).kind, kind, href);
	assert.equal(cleanHref('https://os.example/?code=k&state=s1&x=2'), 'https://os.example/?x=2');
});

test('grants', () => {
	assert.deepEqual(codeGrant(client, 'k', 'v1'), {
		grant_type: 'authorization_code',
		code: 'k',
		redirect_uri: 'https://os.example/',
		client_id: 'c1',
		code_verifier: 'v1',
		resource: 'https://hub.example/mcp',
	});
	assert.equal(refreshGrant(client, 'r').grant_type, 'refresh_token');
});

test('tokens and refresh timing', () => {
	const table: [unknown, string, ReturnType<typeof parseTokens>][] = [
		[{ access_token: 'a', refresh_token: 'r', expires_in: 10 }, '', { access_token: 'a', refresh_token: 'r', expires_at: 11_000 }],
		[{ access_token: 'a' }, 'old', { access_token: 'a', refresh_token: 'old', expires_at: 0 }],
		[{ error: 'invalid_grant' }, 'old', null],
		[null, '', null],
	];
	for (const [raw, prev, want] of table) assert.deepEqual(parseTokens(raw, 1000, prev), want);
	assert.equal(needsRefresh({ access_token: 'a', refresh_token: 'r', expires_at: 100_000 }, 50_000), true);
	assert.equal(needsRefresh({ access_token: 'a', refresh_token: 'r', expires_at: 200_000 }, 50_000), false);
	assert.equal(needsRefresh({ access_token: 'a', refresh_token: '', expires_at: 1 }, 50_000), false);
	assert.equal(needsRefresh({ access_token: 'a', refresh_token: 'r', expires_at: 0 }, 50_000), false);
});

test('refresh answer: only BezHands refusing the token ends the session', () => {
	const table: [number, unknown, string][] = [
		[200, { access_token: 'a', refresh_token: 'r2', expires_in: 10 }, 'tokens'],
		[400, { error: 'invalid_grant' }, 'refused'],
		[401, { error: 'invalid_client' }, 'refused'],
		[200, { error: 'invalid_grant' }, 'refused'],
		[503, null, 'temporary'],
		[502, '<html>', 'temporary'],
		[200, null, 'temporary'],
	];
	for (const [status, raw, kind] of table) assert.equal(refreshAnswer(status, raw, 1000, 'r').kind, kind, `${status} ${JSON.stringify(raw)}`);
	const kept = refreshAnswer(200, { access_token: 'a' }, 1000, 'r');
	assert.equal(kept.kind === 'tokens' && kept.tokens.refresh_token, 'r');
});

test('base64url', () => {
	assert.equal(base64url(new Uint8Array([251, 255, 191])), '-_-_');
	assert.equal(base64url(new Uint8Array([1])), 'AQ');
});
