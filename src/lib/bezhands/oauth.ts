// Pure OAuth decisions for the BezHands connection: authorization code with
// PKCE, the same flow ChatGPT and Claude use. No network, storage or clock
// here; the adapter in session.ts passes them in.

export const OAUTH_SCOPE = 'gptadmin.read gptadmin.exec offline_access';

export type Client = { hub: string; redirect_uri: string; client_id: string };

export type Tokens = {
	access_token: string;
	refresh_token: string;
	/** Unix milliseconds; 0 when the hub did not say. */
	expires_at: number;
};

export type Pending = { state: string; verifier: string; hub: string; redirect_uri: string };

export function trimHub(hub: string): string {
	return hub.trim().replace(/\/+$/, '');
}

/** The protected resource is the hub's MCP endpoint. */
export function resourceOf(hub: string): string {
	return `${trimHub(hub)}/mcp`;
}

/** The page itself receives the code; query and hash never belong to it. */
export function redirectUriOf(href: string): string {
	const url = new URL(href);
	return `${url.origin}${url.pathname}`;
}

export function registrationBody(redirect_uri: string) {
	return {
		client_name: 'Cloud OS',
		redirect_uris: [redirect_uri],
		grant_types: ['authorization_code', 'refresh_token'],
		response_types: ['code'],
		token_endpoint_auth_method: 'none',
	};
}

export function authorizeUrl(client: Client, pending: Pending, challenge: string): string {
	const q = new URLSearchParams({
		response_type: 'code',
		client_id: client.client_id,
		redirect_uri: client.redirect_uri,
		state: pending.state,
		scope: OAUTH_SCOPE,
		code_challenge: challenge,
		code_challenge_method: 'S256',
		resource: resourceOf(client.hub),
	});
	return `${trimHub(client.hub)}/oauth/authorize?${q}`;
}

export type Callback =
	| { kind: 'none' }
	| { kind: 'code'; code: string }
	| { kind: 'error'; message: string };

/** Reads the redirect back from BezHands; a foreign state is refused. */
export function parseCallback(href: string, pending: Pending | null): Callback {
	const q = new URL(href).searchParams;
	const code = q.get('code');
	const error = q.get('error');
	if (!code && !error) return { kind: 'none' };
	if (!pending || q.get('state') !== pending.state) {
		return { kind: 'error', message: 'Вход устарел. Попробуйте ещё раз.' };
	}
	if (error) {
		return {
			kind: 'error',
			message: error === 'access_denied' ? 'Вход отменён.' : q.get('error_description') || error,
		};
	}
	return { kind: 'code', code };
}

/** The address without the OAuth answer, for history.replaceState. */
export function cleanHref(href: string): string {
	const url = new URL(href);
	for (const key of ['code', 'state', 'error', 'error_description', 'iss']) {
		url.searchParams.delete(key);
	}
	return url.toString();
}

export function codeGrant(client: Client, code: string, verifier: string): Record<string, string> {
	return {
		grant_type: 'authorization_code',
		code,
		redirect_uri: client.redirect_uri,
		client_id: client.client_id,
		code_verifier: verifier,
		resource: resourceOf(client.hub),
	};
}

export function refreshGrant(client: Client, refresh_token: string): Record<string, string> {
	return {
		grant_type: 'refresh_token',
		refresh_token,
		client_id: client.client_id,
		resource: resourceOf(client.hub),
	};
}

/** Token endpoint answer to Tokens; a refresh may omit a new refresh token. */
export function parseTokens(raw: unknown, now: number, previous_refresh = ''): Tokens | null {
	const r = raw as Record<string, unknown> | null;
	if (!r || typeof r.access_token !== 'string' || !r.access_token) return null;
	const ttl = typeof r.expires_in === 'number' && r.expires_in > 0 ? r.expires_in : 0;
	return {
		access_token: r.access_token,
		refresh_token: typeof r.refresh_token === 'string' && r.refresh_token ? r.refresh_token : previous_refresh,
		expires_at: ttl ? now + ttl * 1000 : 0,
	};
}

/** Refresh a minute early so a call never starts with a dying token. */
export function needsRefresh(tokens: Tokens, now: number): boolean {
	return tokens.expires_at > 0 && tokens.expires_at - 60_000 <= now && tokens.refresh_token !== '';
}

export type RefreshAnswer = { kind: 'tokens'; tokens: Tokens } | { kind: 'refused' } | { kind: 'temporary' };

/** Only BezHands refusing the refresh token ends the session; a fault of the service does not. */
export function refreshAnswer(status: number, raw: unknown, now: number, previous_refresh = ''): RefreshAnswer {
	const error = (raw as { error?: unknown } | null)?.error;
	if (status === 400 || status === 401 || error === 'invalid_grant' || error === 'invalid_client') return { kind: 'refused' };
	if (status !== 200) return { kind: 'temporary' };
	const tokens = parseTokens(raw, now, previous_refresh);
	return tokens ? { kind: 'tokens', tokens } : { kind: 'temporary' };
}

export function base64url(bytes: Uint8Array): string {
	let s = '';
	for (const b of bytes) s += String.fromCharCode(b);
	return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
