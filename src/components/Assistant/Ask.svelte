<script lang="ts">
	import { tick } from 'svelte';
	import { deskTools, type Turn, type Tool } from '🍎/lib/assistant/desk';
	import type { assistantAddress } from '🍎/lib/assistant/policy';

	const { address }: { address: NonNullable<ReturnType<typeof assistantAddress>> } = $props();
	let launcher = $state<HTMLButtonElement>();
	let status = $state<'idle' | 'loading' | 'ready' | 'failed'>('idle');
	let attempt = $state(0);

	function load() {
		if (status !== 'idle' && status !== 'failed') return;
		status = 'loading';
		attempt++;
	}

	$effect(() => {
		const button = launcher;
		if (!button || !attempt) return;
		const lifetime = new AbortController();
		const script: HTMLScriptElement & { siteAssistantHost?: {
			launcher: HTMLButtonElement;
			signal: AbortSignal;
			ready: () => void;
			tools: (turn: Turn) => Tool[];
		} } = document.createElement('script');
		const fail = () => {
			if (lifetime.signal.aborted || status === 'ready') return;
			status = 'failed';
			lifetime.abort();
		};
		const timeout = setTimeout(fail, 15_000);
		script.src = address.src;
		script.async = true;
		script.referrerPolicy = 'no-referrer';
		script.dataset.project = address.project;
		script.dataset.storage = script.dataset.analytics = 'off';
		script.siteAssistantHost = {
			launcher: button, signal: lifetime.signal, tools: deskTools,
			ready: () => {
				clearTimeout(timeout);
				status = 'ready';
				void tick().then(() => { if (!lifetime.signal.aborted) button.click(); });
			},
		};
		script.onerror = fail;
		script.addEventListener('site-assistant:installed', fail);
		document.head.append(script);
		return () => { clearTimeout(timeout); lifetime.abort(); script.remove(); };
	});
</script>

<button type="button" bind:this={launcher} disabled={status === 'loading'}
	aria-expanded="false" onclick={load}>
	{status === 'loading' ? 'Подключаем…' : 'Попросить'}
</button>
{#if status === 'failed'}
	<span class="failure" role="status">Помощник недоступен. Нажмите «Попросить» ещё раз.</span>
{/if}

<style>
	button { min-height: 27px; padding: 0 8px; border-radius: 6px; white-space: nowrap; cursor: pointer; }
	button:hover, button:global([aria-expanded='true']) { background: hsla(var(--system-color-dark-hsl), .1); }
	button:disabled { opacity: .63; cursor: wait; }
	.failure {
		position: absolute; top: calc(100% + 6px); right: 12px; max-width: calc(100vw - 24px);
		padding: 8px 12px; border-radius: 8px; background: var(--system-color-light); box-shadow: 0 5px 16px #0004;
	}
	:global(body > site-assistant-widget:not([data-host])) { display: none !important; }
	:global(body.light site-assistant-widget[data-host]) { color-scheme: light !important; }
	:global(body.dark site-assistant-widget[data-host]) { color-scheme: dark !important; }
</style>
