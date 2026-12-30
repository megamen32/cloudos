<script lang="ts">
	const { compact, maximized, onclose, onminimize, onmaximize }: {
		compact: boolean; maximized: boolean;
		onclose: () => void; onminimize: () => void; onmaximize: () => void;
	} = $props();
</script>

<div class="lights">
	<button type="button" aria-label="Закрыть" title="Закрыть" onclick={onclose} class="close">
		<svg viewBox="0 0 12 12" aria-hidden="true"><path d="m3 3 6 6m0-6L3 9" /></svg>
	</button>
	<button type="button" aria-label="Свернуть" title="Свернуть" onclick={onminimize} class="minimize">
		<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6h8" /></svg>
	</button>
	{#if !compact}
		{@const label = maximized ? 'Обычный размер' : 'Развернуть'}
		<button type="button" aria-label={label} title={label} onclick={onmaximize} class="maximize">
			<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 8V3h5M4 9h5V4" /></svg>
		</button>
	{/if}
</div>

<style>
	.lights { display: flex; align-items: center; }
	button { width: 26px; height: 30px; border-radius: 6px; cursor: pointer; }
	button::before {
		content: '';
		position: absolute;
		width: 13px;
		height: 13px;
		border-radius: 50%;
		background: var(--fill);
		box-shadow: inset 0 0 0 1px #0002;
	}
	.close { --fill: #ff605a; }
	.minimize { --fill: #ffbe38; }
	.maximize { --fill: #32cb56; }
	svg {
		position: relative;
		width: 9px;
		height: 9px;
		stroke: #211b1b;
		stroke-width: 1.6;
		stroke-linecap: round;
		stroke-linejoin: round;
		fill: none;
		opacity: 0;
		pointer-events: none;
	}
	.lights:hover svg, button:focus-visible svg { opacity: 1; }
</style>
