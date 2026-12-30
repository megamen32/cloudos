// Adapter: OAuth sign-in to BezHands straight from the browser. Storage,
// network, crypto and the clock live here; the decisions are in oauth.ts.
// The connection appears in the BezHands panel like ChatGPT or Claude, with
// its own rights, and is revoked there.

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
	registrationBody,
	trimHub,
	type Client,
	type Pending,
	type Tokens,
} from './oauth.ts';
import { BezHandsError } from './mcp.ts';

const KEY = {
	hub: 'cloudos:hub',
	client: 'cloudos:bezhands-client',
	tokens: 'cloudos:bezhands-tokens',
	pending: 'cloudos:bezhands-pending',
};

function read<T>(store: Storage, key: string): T | null {
	try {
		return JSON.parse(store.getItem(key) ?? 'null');
	} catch {
		return null;
	}
}

function write(store: Storage, key: string, value: unknown) {
	if (value == null) store.removeItem(key);
	else store.setItem(key, JSON.stringify(value));
}

/** Cloud OS is served by BezHands itself unless a hub address was set. */
export function hubUrl(): string {
	return trimHub(localStorage.getItem(KEY.hub) || location.origin);
}

export function isSignedIn(): boolean {
	return read<Tokens>(localStorage, KEY.tokens) !== null;
}

async function form(url: string, body: Record<string, string>): Promise<{ status: number; json: any }> {
	let res: Response;
	try {
		res = await fetch(url, {
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
			body: new URLSearchParams(body),
			signal: AbortSignal.timeout(20_000),
		});
	} catch {
		throw new BezHandsError('network', 'BezHands не отвечает.');
	}
	return { status: res.status, json: await res.json().catch(() => null) };
}

async function client(hub: string, redirect_uri: string): Promise<Client> {
	const saved = read<Client>(localStorage, KEY.client);
	if (saved && saved.hub === hub && saved.redirect_uri === redirect_uri) return saved;
	let res: Response;
	try {
		res = await fetch(`${hub}/register`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify(registrationBody(redirect_uri)),
			signal: AbortSignal.timeout(20_000),
		});
	} catch {
		throw new BezHandsError('network', 'BezHands не отвечает.');
	}
	const json = await res.json().catch(() => null);
	if (!res.ok || typeof json?.client_id !== 'string') {
		throw new BezHandsError('failed', json?.error_description || 'BezHands не принял подключение.');
	}
	const fresh = { hub, redirect_uri, client_id: json.client_id };
	write(localStorage, KEY.client, fresh);
	return fresh;
}

function random(bytes: number): string {
	return base64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function challengeOf(verifier: string): Promise<string> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
	return base64url(new Uint8Array(digest));
}

/** Leaves the page for the BezHands consent screen. */
export async function signIn(): Promise<void> {
	const hub = hubUrl();
	const c = await client(hub, redirectUriOf(location.href));
	const pending: Pending = { state: random(16), verifier: random(32), hub, redirect_uri: c.redirect_uri };
	write(sessionStorage, KEY.pending, pending);
	location.assign(authorizeUrl(c, pending, await challengeOf(pending.verifier)));
}

/** Finishes a sign-in when the page is the redirect back; null otherwise. */
export async function completeSignIn(): Promise<{ ok: true } | { ok: false; message: string } | null> {
	const pending = read<Pending>(sessionStorage, KEY.pending);
	const cb = parseCallback(location.href, pending);
	if (cb.kind === 'none') return null;
	history.replaceState(history.state, '', cleanHref(location.href));
	write(sessionStorage, KEY.pending, null);
	if (cb.kind === 'error') return { ok: false, message: cb.message };
	const c = read<Client>(localStorage, KEY.client);
	if (!c || c.hub !== pending.hub) return { ok: false, message: 'Вход устарел. Попробуйте ещё раз.' };
	const { json } = await form(`${c.hub}/oauth/token`, codeGrant(c, cb.code, pending.verifier));
	const tokens = parseTokens(json, Date.now());
	if (!tokens) return { ok: false, message: json?.error_description || 'BezHands не выдал доступ.' };
	write(localStorage, KEY.tokens, tokens);
	return { ok: true };
}

/** Forgets this device's access; the connection itself is revoked in the panel. */
export function signOut() {
	write(localStorage, KEY.tokens, null);
}

let refreshing: Promise<boolean> | null = null;

/** Trades the refresh token once per tab; false and signed out only when BezHands refuses it. */
export function refresh(): Promise<boolean> {
	refreshing ??= trade().finally(() => (refreshing = null));
	return refreshing;
}

async function trade(): Promise<boolean> {
	const tokens = read<Tokens>(localStorage, KEY.tokens);
	const c = read<Client>(localStorage, KEY.client);
	if (!tokens?.refresh_token || !c) {
		signOut();
		return false;
	}
	const sent = tokens.refresh_token;
	const { status, json } = await form(`${c.hub}/oauth/token`, refreshGrant(c, sent));
	// The session may have changed while the answer was on its way: a logout or another tab's refresh.
	const current = read<Tokens>(localStorage, KEY.tokens)?.refresh_token ?? null;
	if (current !== sent) return current !== null;
	const answer = refreshAnswer(status, json, Date.now(), sent);
	if (answer.kind === 'temporary') throw new BezHandsError('network', 'BezHands не отвечает.');
	if (answer.kind === 'refused') {
		signOut();
		return false;
	}
	write(localStorage, KEY.tokens, answer.tokens);
	return true;
}

export async function accessToken(): Promise<string> {
	// A token belongs to the hub that issued it and is never sent to another one.
	if (read<Client>(localStorage, KEY.client)?.hub !== hubUrl()) {
		signOut();
		throw new BezHandsError('auth', 'Войдите в BezHands.');
	}
	const tokens = read<Tokens>(localStorage, KEY.tokens);
	if (tokens && needsRefresh(tokens, Date.now())) await refresh();
	const current = read<Tokens>(localStorage, KEY.tokens);
	if (!current) throw new BezHandsError('auth', 'Войдите в BezHands.');
	return current.access_token;
}
