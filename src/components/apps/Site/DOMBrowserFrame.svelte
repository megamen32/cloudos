<script lang="ts">
	import { onDestroy } from 'svelte';
	import { frameEvent, protocol, viewerURL, type FrameState } from '🍎/lib/site-apps/frame';
	import type { Mode } from '🍎/lib/site-apps/registry';

	const { endpoint, instance, title, request, onstate, onfocus, onerror }: {
		endpoint: URL;
		instance: string;
		title: string;
		request: { url: string };
		onstate: (state: FrameState) => void;
		onfocus: () => void;
		onerror: (message: string) => void;
	} = $props();

	let frame: HTMLIFrameElement;
	let expectedOrigin = '';
	let ready = $state(false);
	let sent: typeof request | null = null;
	let wait: ReturnType<typeof setTimeout>;
	// The window is created once per address: a later address goes through the viewer.
	const opened = request.url;
	const src = $derived(viewerURL(endpoint, location.origin, instance, opened));

	function resetWait() {
		clearTimeout(wait);
		wait = setTimeout(() => onerror('Окно сайта не ответило. Проверьте адрес и разрешение на встраивание.'), 25_000);
	}

	$effect(() => {
		expectedOrigin = endpoint.origin;
		resetWait();
	});
	onDestroy(() => clearTimeout(wait));

	function send(command: { type: 'navigate'; url: string } | { type: 'mode'; mode: Mode }) {
		frame?.contentWindow?.postMessage({ protocol, instance, ...command }, expectedOrigin);
	}

	export function setMode(mode: Mode) {
		if (ready) send({ type: 'mode', mode });
	}

	$effect(() => {
		if (!ready || sent === request) return;
		sent = request;
		send({ type: 'navigate', url: request.url });
	});

	function receive(event: MessageEvent) {
		if (!frame || event.source !== frame.contentWindow || event.origin !== expectedOrigin) return;
		const message = frameEvent(event.data, instance);
		if (!message) return;
		switch (message.type) {
			case 'ready':
				clearTimeout(wait);
				onerror('');
				ready = true;
				break;
			case 'origin':
				expectedOrigin = message.origin;
				ready = false;
				resetWait();
				break;
			case 'state':
				onstate(message.state);
				break;
			case 'focus':
				onfocus();
				break;
			case 'error':
				clearTimeout(wait);
				onerror('Не удалось открыть страницу или сменить режим. Повторите попытку.');
				break;
		}
	}
</script>

<svelte:window onmessage={receive} />
<iframe {src} {title} bind:this={frame} referrerpolicy="no-referrer"></iframe>

<style>
	iframe { display: block; flex: 1; width: 100%; min-height: 0; border: 0; }
</style>
