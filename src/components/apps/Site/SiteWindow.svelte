<script lang="ts">
	import { attachViewer } from '🍎/lib/assistant/viewer';
	import { onMount } from 'svelte';
	import { browserEndpoint, type FrameState } from '🍎/lib/site-apps/frame';
	import { destination, siteID, type Mode } from '🍎/lib/site-apps/registry';
	import { dispatch, openWindow } from '🍎/state/apps.svelte';
	import { browserSettings, registry, saveMode, saveSite, viewerInstance, type AppID } from '🍎/state/registry.svelte';
	import DOMBrowserFrame from './DOMBrowserFrame.svelte';
	import PublishPort from './PublishPort.svelte';

	const { id, title, onstate }: { id: AppID; title: string; onstate: (state: FrameState | null) => void } = $props();
	const isBrowser = $derived(id === 'browser');
	const endpoint = $derived(browserEndpoint(browserSettings.url));
	let instance = $state('');
	let viewer: DOMBrowserFrame | undefined = $state();
	let frameState: FrameState | null = $state(null);
	let request = $state<{ url: string } | null>(null);
	let draft = $state('');
	let edit = $state(false);
	let portForm = $state<{ port: number | null; path: string } | null>(null);
	let error = $state('');
	let frameError = $state('');
	let initialMode: Mode | null = null;
	let modeSent = false;
	let pending = $state(false);
	let restart = $state(0);

	const page = $derived(pending || frameState?.loading ? null : frameState?.page);
	const pinned = $derived(page && registry.sites[siteID(page.url)]);

	onMount(() => {
		instance = viewerInstance(id);
		const site = registry.sites[id];
		if (site) {
			initialMode = site.mode;
			request = { url: site.url };
			pending = true;
		}
	});

	$effect(() => {
		const frame = viewer;
		if (frame) return attachViewer(id, {
			state: () => !pending && !frameError && frameState ? frameState : null,
			call: frame.callTool,
		});
	});

	function update(state: FrameState) {
		const previous = frameState?.page;
		if (state.page && !state.page.icon && previous?.url === state.page.url) {
			state = { ...state, page: { ...state.page, icon: previous.icon } };
		}
		frameState = state;
		onstate(state);
		if (!state.page || state.loading) return;
		pending = false;
		if (!edit) draft = state.page.url;
		if (!modeSent && initialMode && state.modes.includes(initialMode)) {
			modeSent = true;
			if (initialMode !== state.mode) {
				viewer?.setMode(initialMode);
				return;
			}
		}
		if (modeSent) saveMode(id, state.mode);
	}

	export function setMode(mode: Mode) {
		modeSent = true;
		viewer?.setMode(mode);
	}

	function go(url: string) {
		portForm = null;
		draft = url;
		edit = false;
		error = '';
		frameError = '';
		pending = true;
		request = { url };
	}

	function submit(event: SubmitEvent) {
		event.preventDefault();
		const target = destination(draft);
		if (!target) { error = 'Введите адрес сайта.'; return; }
		error = '';
		if ('port' in target) portForm = target;
		else go(target.url);
	}

	function pin() {
		if (!page || !frameState) return;
		saveSite(page, frameState.mode);
	}

	function settings() { openWindow('settings'); }

	function retry() {
		frameError = '';
		if (frameState?.page) request = { url: frameState.page.url };
		frameState = null;
		onstate(null);
		pending = true;
		restart++;
	}
</script>

<div class="site">
	{#if isBrowser}
		<form class="address" onsubmit={submit}>
			<input bind:value={draft} oninput={() => { edit = true; }} type="text" inputmode="url"
				aria-label="Адрес сайта" placeholder="Адрес сайта" autocapitalize="off" autocomplete="off" spellcheck="false" />
			<button disabled={!endpoint}>Открыть</button>
			<button type="button" class="pin" onclick={pin} disabled={!page || !!pinned}>
				{pinned ? 'Закреплено в Dock' : 'Закрепить в Dock'}
			</button>
		</form>
	{/if}

	{#if error}<p class="message" role="alert">{error}</p>{/if}
	{#if portForm}
		<PublishPort initial={portForm.port} path={portForm.path} onopen={go}
			oncancel={() => (portForm = null)} onsettings={settings} />
	{/if}

	{#if !endpoint}
		<div class="empty">
			<p>Укажите адрес браузера в настройках.</p>
			<button onclick={settings}>Настройки</button>
		</div>
	{:else if request}
		{#if frameError}
			<div class="message" role="alert">{frameError} <button onclick={retry}>Повторить</button></div>
		{/if}
		{#key `${endpoint.href}:${restart}`}
			<DOMBrowserFrame {endpoint} {instance} {title} {request} bind:this={viewer}
				onstate={update} onerror={(message) => { frameError = message; }}
				onfocus={() => dispatch({ type: 'focus', id })} />
		{/key}
	{:else if !portForm}
		<div class="empty">
			<p>Откройте сайт или порт на своей машине.</p>
			<button onclick={() => (portForm = { port: null, path: '/' })}>Открыть порт</button>
		</div>
	{/if}
</div>

<style>
	.site { display: flex; flex-direction: column; height: 100%; min-height: 0; }
	.address { display: flex; gap: 5px; padding: 6px; border-bottom: 1px solid var(--window-line); }
	input, button { min-height: 34px; border: 1px solid var(--window-line); border-radius: 6px; padding: 4px 8px; }
	input { flex: 1; min-width: 0; }
	button { background: var(--window-bar); white-space: nowrap; cursor: pointer; }
	button:disabled { opacity: .58; cursor: default; }
	.pin:not(:disabled) { background: #126a6d; color: #fff; }
	@media (max-width: 760px) {
		.address { display: grid; grid-template-columns: minmax(0, 1fr) max-content; }
		input { font-size: 16px; }
		.address button { min-height: 40px; }
		.pin { grid-column: 1 / -1; }
	}
	.empty { display: grid; justify-items: center; gap: 12px; margin: auto; padding: 12px; text-align: center; }
	.message { padding: 6px 10px; font-size: .85rem; }
</style>
