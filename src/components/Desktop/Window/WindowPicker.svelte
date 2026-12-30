<script lang="ts">
	import { onMount } from 'svelte';
	import { getApp } from '🍎/state/registry.svelte';
	import type { AppID } from '🍎/state/apps.svelte';
	import { rectStyle } from './geometry';
	import type { Rect, Side } from './geometry';

	const { side, compact, rect, groups, choose, cancel }: {
		side: Side; compact: boolean; rect: Rect; groups: { open: AppID[]; other: AppID[] };
		choose: (id: AppID) => void; cancel: () => void;
	} = $props();
	let panel: HTMLElement;
	onMount(() => panel.querySelector<HTMLButtonElement>('.cards button')?.focus({ preventScroll: true }));
</script>

{#snippet cards(group: AppID[])}
	<div class="cards">
		{#each group as id (id)}
			{@const app = getApp(id)}
			{#if app}
				<button type="button" onclick={() => choose(id)}>
					<img src={app.icon} alt="" referrerpolicy="no-referrer" />
					{app.title}
				</button>
			{/if}
		{/each}
	</div>
{/snippet}

<section class="picker" style={rectStyle(rect)} aria-labelledby="window-picker-title" bind:this={panel}>
	<header>
		<h2 id="window-picker-title">Что поставить {compact ? (side === 'left' ? 'сверху' : 'снизу') : (side === 'left' ? 'слева' : 'справа')}?</h2>
		<button type="button" class="cancel" onclick={cancel} aria-label="Отменить выбор">×</button>
	</header>
	{#if groups.open.length}
		<h3>Открытые окна</h3>
		{@render cards(groups.open)}
	{/if}
	{#if groups.other.length}
		<h3>Приложения</h3>
		{@render cards(groups.other)}
	{/if}
</section>

<style>
	.picker {
		position: absolute;
		z-index: 21;
		padding: 16px;
		overflow: auto;
		border-radius: 12px;
		background: var(--window-surface);
		color: var(--system-color-dark);
		box-shadow: 0 0 0 1px var(--window-line), 0 8px 26px #0003;
	}
	header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
	h2 { font-size: 1.08rem; font-weight: 600; }
	h3 { font-size: 0.8rem; margin: 14px 0 8px; }
	button { cursor: pointer; }
	.cancel { width: 36px; height: 34px; border-radius: 8px; font-size: 24px; }
	.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(115px, 1fr)); gap: 10px; }
	.cards button {
		flex-direction: column;
		gap: 7px;
		padding: 10px 5px;
		border: 1px solid var(--window-line);
		border-radius: 10px;
		background: var(--window-bar);
		font-size: 0.86rem;
	}
	.cards button:hover, .cancel:hover { background: hsla(var(--system-color-primary-hsl), 0.15); }
	img { width: 42px; height: 42px; }
</style>
