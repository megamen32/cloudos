<script lang="ts">
	import { desktopScreen } from '🍎/lib/bezhands/client';
	import { controllerLabel, screenPoint, type ScreenState } from '🍎/lib/bezhands/screen';

	const { machine, name }: { machine: string; name: string } = $props();
	const POLL_MS = 750;
	let visible = $state(!document.hidden);
	let attempt = $state(0);
	let session: ReturnType<typeof viewScreen> | undefined;
	let screen = $state<ScreenState | null>(null);
	let problem = $state('');
	let changing = $state(false);
	let clickTime = $state<number | null>(null);

	$effect(() => {
		const current = machine;
		if (!visible || !current) return;
		void attempt;
		session = viewScreen(current);
		return session.close;
	});

	function viewScreen(machine: string) {
		const id = crypto.randomUUID();
		let closed = false;
		let pending = false;
		let mayOwn = false;
		let timer: ReturnType<typeof setTimeout>;
		let inFlight: Promise<void> = Promise.resolve();
		screen = null;
		problem = '';
		changing = false;
		clickTime = null;

		type Action = Parameters<typeof desktopScreen>[2];

		async function run(action: Action) {
			clearTimeout(timer);
			const polling = action.action === 'frame';
			const started = performance.now();
			pending = true;
			changing = true;
			if (action.action === 'take') mayOwn = true;
			try {
				const result = await desktopScreen(machine, id, action);
				mayOwn = result.controller === 'you';
				if (closed) return;
				screen = result;
				if (result.problem) {
					problem = result.problem;
				} else if (action.action === 'click') {
					clickTime = Math.round(performance.now() - started);
				}
			} catch (error) {
				if (closed) return;
				screen = null;
				problem = error instanceof Error ? error.message : 'Экран сейчас недоступен.';
				if (action.action === 'click') problem = `Щелчок не подтверждён. ${problem}`;
			} finally {
				pending = false;
				if (!closed) {
					changing = false;
					if (!problem) timer = setTimeout(() => send({ action: 'frame' }), polling ? POLL_MS : 0);
					else void release();
				}
			}
		}

		function send(action: Action) {
			if (!closed && !pending) inFlight = run(action);
		}

		async function release() {
			if (!mayOwn) return;
			mayOwn = false;
			// A disconnected tab cannot release; BezHands must expire the lease.
			await desktopScreen(machine, id, { action: 'release' }).catch(() => {});
		}

		send({ action: 'frame' });
		return {
			send,
			close() {
				closed = true;
				clearTimeout(timer);
				void inFlight.then(release);
				screen = null;
			},
		};
	}

	function clickFrame(event: MouseEvent) {
		const frame = screen?.frame;
		if (event.detail === 0 || !frame || screen?.controller !== 'you' || changing) return;
		const image = (event.currentTarget as HTMLButtonElement).querySelector('img');
		if (!image?.complete || !image.naturalWidth || image.currentSrc !== frame.src) return;
		const point = screenPoint({ x: event.clientX, y: event.clientY }, image.getBoundingClientRect(), frame);
		if (point) session?.send({ action: 'click', frame: frame.id, ...point });
	}
</script>

<svelte:document onvisibilitychange={() => (visible = !document.hidden)} />

<section class="screen" aria-label="Экран машины">
	<div class="toolbar">
		<strong>{name}</strong>
		<span role="status">{problem ? 'Показ остановлен' : screen ? controllerLabel(screen.controller) : 'Подключение…'}</span>
		{#if screen?.controller === 'you'}
			<button disabled={changing || !!problem} onclick={() => session?.send({ action: 'release' })}>Отпустить мышь</button>
		{:else if screen?.controller === 'none'}
			<button disabled={changing || !!problem || !screen.frame} onclick={() => session?.send({ action: 'take' })}>Взять мышь</button>
		{/if}
	</div>
	{#if problem}
		<div class="message">
			<p role="status">{problem}</p>
			<button onclick={() => attempt++}>Повторить подключение</button>
		</div>
	{:else if screen?.frame}
		<button class="picture" type="button" aria-label="Щёлкнуть на экране машины"
			disabled={screen.controller !== 'you' || changing} onclick={clickFrame}>
			<img src={screen.frame.src} alt="Снимок экрана" draggable="false" />
		</button>
	{:else}
		<div class="message" role="status">Ждём снимок…</div>
	{/if}
	<div class="note">
		<span>Мышь общая. Экран должен быть включён и разблокирован.</span>
		{#if clickTime !== null}<output>Щелчок: {clickTime} мс</output>{/if}
	</div>
</section>

<style>
	.screen { height: 100%; min-height: 0; display: flex; flex-direction: column; }
	.toolbar, .note { display: flex; flex-wrap: wrap; align-items: center; gap: 5px 12px; padding: 8px 12px; }
	.toolbar { min-height: 46px; }
	.toolbar strong { min-width: 0; overflow-wrap: anywhere; }
	.toolbar button { margin-inline-start: auto; }
	button:not(.picture) {
		padding: 6px 10px;
		min-height: 34px;
		border: 1px solid hsla(var(--system-color-dark-hsl), .28);
		border-radius: 6px;
	}
	button:enabled { cursor: pointer; }
	button:focus-visible { outline: 2px solid var(--system-color-primary); outline-offset: -2px; }
	button:disabled:not(.picture) { opacity: .6; }
	.picture, .message { flex: 1; min-height: 0; min-width: 0; }
	.picture { display: block; width: 100%; background: #191b20; }
	.picture:enabled { cursor: crosshair; }
	img { display: block; width: 100%; height: 100%; object-fit: contain; }
	.message { display: grid; align-content: center; justify-items: center; gap: 10px; text-align: center; padding: 12px; overflow: auto; }
	.note { font-size: .77rem; justify-content: space-between; }
	output { white-space: nowrap; font-variant-numeric: tabular-nums; }
</style>
