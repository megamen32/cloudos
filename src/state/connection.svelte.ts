// Connection to BezHands and the shared desk. The desk file lives on the
// machine a person chose; localStorage keeps only a quick copy for the next
// start. Decisions are in lib/bezhands/desk.ts, this file only wires effects.

import { colors } from '🍎/configs/theme/colors.config.ts';
import { wallpapers_config, type WallpaperID } from '🍎/configs/wallpapers/wallpaper.config.ts';
import { connect, onConnectionFailure, readFile, writeFile, BezHandsError } from '🍎/lib/bezhands/client.ts';
import { DESK_PATH, mergeDesk, parseDesk, planSync, sameContent, serializeDesk, type Desk } from '🍎/lib/bezhands/desk.ts';
import { completeSignIn, isSignedIn, signIn, signOut } from '🍎/lib/bezhands/session.ts';
import { applyRegistry, deskExtras, registry } from './registry.svelte';
import { preferences } from './preferences.svelte.ts';

export const connection = $state({
	status: 'signed_out' as 'signed_out' | 'ready' | 'update',
	message: '',
	desk_machine: localStorage.getItem('cloudos:desk-machine') ?? '',
	desk_message: '',
});

const BASE_KEY = 'cloudos:desk-base';
let base: Desk | null = parseDesk(localStorage.getItem(BASE_KEY));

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
		layout: { ...deskExtras.layout },
	};
}

function apply(desk: Desk) {
	if (desk.wallpaper && desk.wallpaper in wallpapers_config) preferences.wallpaper = desk.wallpaper as WallpaperID;
	const t = desk.theme;
	if (t && (t.scheme === 'light' || t.scheme === 'dark') && t.primaryColor in colors) {
		preferences.theme = { scheme: t.scheme, primaryColor: t.primaryColor as keyof typeof colors };
	}
	applyRegistry(desk.sites, desk.dock);
	deskExtras.layout = desk.layout;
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
	if (!machine || connection.status !== 'ready') return;
	if (syncing) {
		again = true;
		return;
	}
	syncing = true;
	try {
		for (let attempt = 0; attempt < 3; attempt++) {
			const before = localDesk();
			const plan = planSync(base, before, await readRemote(machine));
			if (plan.action === 'push') {
				try {
					await writeFile(machine, DESK_PATH, serializeDesk(plan.desk), plan.expected);
				} catch (e) {
					// Another device wrote between our read and write: read again.
					if (e instanceof BezHandsError && (e.kind === 'conflict' || e.kind === 'missing')) continue;
					throw e;
				}
			}
			if (connection.desk_machine !== machine || connection.status !== 'ready') return;
			const latest = localDesk();
			const applied = mergeDesk(before, latest, plan.desk);
			if (!sameContent(latest, applied)) apply(applied);
			remember(plan.desk);
			connection.desk_message = '';
			return;
		}
		connection.desk_message = 'Стол меняют с другого устройства, повторим позже.';
	} catch (e) {
		connection.desk_message = e instanceof Error ? e.message : String(e);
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
	void syncDesk();
}

export function login() {
	connection.message = '';
	signIn().catch((e) => (connection.message = e instanceof Error ? e.message : String(e)));
}

export function logout() {
	signOut();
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
	if (done && 'message' in done) connection.message = done.message;
	if (!isSignedIn()) return;
	connection.status = 'ready';
	try {
		await connect();
		void syncDesk();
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
