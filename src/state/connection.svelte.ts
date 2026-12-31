// Connection to BezHands and the shared desk. The desk file lives on the
// machine a person chose; localStorage keeps only a quick copy for the next
// start. Decisions are in lib/bezhands/desk.ts, this file only wires effects.

import { colors } from '🍎/configs/theme/colors.config.ts';
import { wallpapers_config, type WallpaperID } from '🍎/configs/wallpapers/wallpaper.config.ts';
import { connect, discoverCards, forgetConnection, onConnectionFailure, readFile, writeFile, BezHandsError } from '🍎/lib/bezhands/client.ts';
import {
	DESK_PATH, mergeDesk, parseDesk, placesOf, planSync, sameContent, serializeDesk, withPlaces, type Desk,
} from '🍎/lib/bezhands/desk.ts';
import { completeSignIn, hubUrl, isSignedIn, signIn, signOut, storeHub } from '🍎/lib/bezhands/session.ts';
import { hubAddress } from '🍎/lib/bezhands/address.ts';
import { knownAddresses } from '🍎/lib/site-apps/first-apps';
import { applyRegistry, firstApps, registry } from './registry.svelte';
import { openWindow, workspace } from './apps.svelte';
import { preferences } from './preferences.svelte.ts';

export const connection = $state({
	status: 'signed_out' as 'signed_out' | 'ready' | 'update',
	message: '',
	hub: hubUrl(),
	prompt: false,
	busy: false,
	desk_machine: localStorage.getItem('cloudos:desk-machine') ?? '',
	desk_message: '',
});

const BASE_KEY = 'cloudos:desk-base';
let base: Desk | null = parseDesk(localStorage.getItem(BASE_KEY));
/** This device's desk when it last started talking to the machine, until both sides agree once. */
let chosen: Desk | null = null;

function remember(desk: Desk | null) {
	base = desk;
	if (desk) localStorage.setItem(BASE_KEY, serializeDesk(desk));
	else localStorage.removeItem(BASE_KEY);
}

function localDesk(): Desk {
	return {
		v: 1,
		rev: base?.rev ?? 0,
		sites: Object.fromEntries(Object.entries(registry.sites).map(([id, site]) => [id, { ...site }])),
		dock: registry.storedOrder ? [...registry.storedOrder] : null,
		wallpaper: preferences.wallpaper,
		theme: { scheme: preferences.theme.scheme, primaryColor: preferences.theme.primaryColor },
		layout: placesOf(workspace.layout),
	};
}

function apply(desk: Desk) {
	if (desk.wallpaper && desk.wallpaper in wallpapers_config) preferences.wallpaper = desk.wallpaper as WallpaperID;
	const t = desk.theme;
	if (t && (t.scheme === 'light' || t.scheme === 'dark') && t.primaryColor in colors) {
		preferences.theme = { scheme: t.scheme, primaryColor: t.primaryColor as keyof typeof colors };
	}
	applyRegistry(desk.sites, desk.dock);
	workspace.layout = withPlaces(workspace.layout, desk.layout);
}

async function readRemote(machine: string): Promise<string | null> {
	try {
		return await readFile(machine, DESK_PATH);
	} catch (e) {
		if (e instanceof BezHandsError && e.kind === 'missing') return null;
		throw e;
	}
}

let syncing = false;
let again = false;

/** Pull the file, merge this device's change, write over the exact text read. */
export async function syncDesk(): Promise<void> {
	const machine = connection.desk_machine;
	const hub = connection.hub;
	const current = () => connection.hub === hub && hubUrl() === hub && connection.desk_machine === machine && connection.status === 'ready';
	if (!machine || !current()) return;
	if (syncing) {
		again = true;
		return;
	}
	syncing = true;
	try {
		for (let attempt = 0; attempt < 3; attempt++) {
			const before = localDesk();
			if (!base && !chosen) chosen = before;
			const remote = await readRemote(machine);
			if (!current()) return;
			const plan = planSync(base ?? chosen, before, remote, base !== null);
			if (plan.action === 'push') {
				try {
					await writeFile(machine, DESK_PATH, serializeDesk(plan.desk), plan.expected);
				} catch (e) {
					// Another device wrote between our read and write: read again.
					if (e instanceof BezHandsError && (e.kind === 'conflict' || e.kind === 'missing')) continue;
					throw e;
				}
			}
			if (!current()) return;
			const latest = localDesk();
			const applied = mergeDesk(before, latest, plan.desk);
			if (!sameContent(latest, applied)) apply(applied);
			remember(plan.desk);
			connection.desk_message = '';
			return;
		}
		connection.desk_message = 'Стол меняют с другого устройства, повторим позже.';
	} catch (e) {
		if (current()) connection.desk_message = e instanceof Error ? e.message : String(e);
	} finally {
		syncing = false;
		if (again) {
			again = false;
			void syncDesk();
		}
	}
}

export function chooseDeskMachine(machine: string) {
	connection.desk_machine = machine;
	localStorage.setItem('cloudos:desk-machine', machine);
	// The chosen machine's file is the truth; this device's copy joins it.
	remember(null);
	chosen = null;
	void syncDesk();
}

const BAD_ADDRESS = 'Введите адрес BezHands, например hub.example.';

export function changeHub(value: string, required = false): string {
	const hub = hubAddress(value);
	if (!hub && (required || value.trim())) return BAD_ADDRESS;
	if (hub !== hubUrl() || hub !== connection.hub) {
		logout();
		connection.desk_machine = '';
		connection.desk_message = '';
		localStorage.removeItem('cloudos:desk-machine');
		remember(null);
		chosen = null;
		firstApps.known = {};
	}
	storeHub(hub);
	connection.hub = hub;
	return '';
}

export function login() {
	if (connection.message) connection.prompt = true;
	else void beginLogin();
}

export async function beginLogin() {
	if (connection.busy) return;
	connection.busy = true;
	connection.message = '';
	const hub = connection.hub;
	try {
		if (await signIn() === 'address') connection.prompt = true;
	} catch (e) {
		if (connection.hub !== hub) return;
		connection.message = e instanceof Error ? e.message : 'Не удалось войти в BezHands.';
		connection.prompt = true;
	} finally {
		connection.busy = false;
	}
}

export function logout() {
	signOut();
	forgetConnection();
	connection.status = 'signed_out';
	connection.message = '';
}

onConnectionFailure((e) => {
	connection.status = e.kind === 'update' ? 'update' : 'signed_out';
	connection.message = e.message;
});

/** Called once at start: finishes a sign-in redirect and checks the hub. */
export async function startConnection() {
	const done = await completeSignIn().catch((e) => ({ ok: false as const, message: String(e?.message ?? e) }));
	if (done && 'message' in done) {
		connection.message = done.message;
		connection.prompt = true;
	}
	if (!isSignedIn()) return;
	connection.status = 'ready';
	try {
		const hub = hubUrl();
		await connect();
		if (connection.hub !== hub || connection.status !== 'ready') return;
		void syncDesk();
		if (!firstApps.done) {
			// BezHands is asked for the apps' addresses; whatever it did not state, a person types.
			const cards = await discoverCards().catch(() => []);
			if (connection.hub === hub && connection.status === 'ready' && !firstApps.done) {
				firstApps.known = knownAddresses(cards, hub);
				openWindow('settings');
			}
		}
	} catch (e) {
		if (connection.status === 'ready') connection.message = e instanceof Error ? e.message : String(e);
	}
}

$effect.root(() => {
	let timer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => {
		const local = localDesk();
		if (base && sameContent(base, local)) return;
		clearTimeout(timer);
		timer = setTimeout(() => void syncDesk(), 1500);
	});
	const pull = () => document.visibilityState === 'visible' && void syncDesk();
	document.addEventListener('visibilitychange', pull);
	const interval = setInterval(pull, 60_000);
	return () => {
		document.removeEventListener('visibilitychange', pull);
		clearInterval(interval);
	};
});
