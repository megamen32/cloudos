<script lang="ts">
	import type { PageRequest } from '🍎/lib/assistant/viewer';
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
	let tools = false;
	const calls = new Map<string, { finish: (error?: Error, value?: unknown) => void; cancel: () => void }>();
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
	function clearCalls(disconnect = true) {
		for (const { cancel } of calls.values()) cancel();
		if (disconnect) tools = false;
	}
	onDestroy(() => { clearTimeout(wait); clearCalls(); });

	export function callTool(request: PageRequest, signal: AbortSignal): Promise<unknown> {
		signal.throwIfAborted();
		const target = frame?.contentWindow;
		if (!ready || !tools || !target) return Promise.reject(Error('Браузер не открыл доступ к этой странице.'));
		const id = crypto.randomUUID();
		const origin = expectedOrigin;
		const deadline = AbortSignal.any([signal, AbortSignal.timeout(15_000)]);
		const send = (message: object) => target.postMessage({ protocol, instance, id, ...message }, origin);
		return new Promise((resolve, reject) => {
			const finish = (error?: Error, value?: unknown) => {
				calls.delete(id);
				deadline.removeEventListener('abort', cancel);
				if (error) reject(error);
				else resolve(value);
			};
			const cancel = () => {
				send({ type: 'tool-cancel' });
				finish(Error(signal.aborted ? 'Остановлено.' : 'Ответ страницы потерян. Проверьте её перед повтором.'));
			};
			calls.set(id, { finish, cancel });
			deadline.addEventListener('abort', cancel, { once: true });
			send({ type: 'tool', ...request });
		});
	}

	function send(command: { type: 'navigate'; url: string } | { type: 'mode'; mode: Mode }) {
		frame?.contentWindow?.postMessage({ protocol, instance, ...command }, expectedOrigin);
	}

	export function setMode(mode: Mode) {
		if (ready) send({ type: 'mode', mode });
	}

	$effect(() => {
		if (!ready || sent === request) return;
		sent = request;
		clearCalls(false);
		send({ type: 'navigate', url: request.url });
	});

	function receive(event: MessageEvent) {
		if (!frame || event.source !== frame.contentWindow || event.origin !== expectedOrigin) return;
		const reply = event.data;
		if (reply?.protocol === protocol && reply.instance === instance && reply.type === 'tool-result') {
			calls.get(reply.id)?.finish(reply.error === true
				? Error('Страница не подтвердила действие. Проверьте окно.') : undefined, reply.value);
			return;
		}
		const message = frameEvent(event.data, instance);
		if (!message) return;
		switch (message.type) {
			case 'ready':
				clearTimeout(wait);
				onerror('');
				ready = true;
				break;
			case 'origin':
				clearCalls();
				expectedOrigin = message.origin;
				ready = false;
				resetWait();
				break;
			case 'state':
				tools = message.state.tools && !message.state.loading;
				onstate(message.state);
				break;
			case 'focus':
				onfocus();
				break;
			case 'error':
				clearCalls();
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
