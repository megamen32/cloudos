<script lang="ts">
	import { wallpapers_config, type WallpaperID } from '🍎/configs/wallpapers/wallpaper.config.ts';
	import { preferences } from '🍎/state/preferences.svelte.ts';

	const current = $derived(wallpapers_config[preferences.wallpaper]);
</script>

<section class="container">
	<header class="titlebar app-window-drag-handle">
		<span>Обои</span>
	</header>

	<section class="main-area">
		<section class="selected-wallpaper-section">
			<div class="image" style:background-image="url('{current[preferences.theme.scheme]}')"></div>

			<div class="info">
				<h2>{current.name}</h2>
			</div>
		</section>

		<div class="wallpapers">
			{#each Object.entries(wallpapers_config) as [id, wallpaper]}
				<div class="wallpaper-button">
					<button
						aria-label={wallpaper.name}
						onclick={() => (preferences.wallpaper = id as WallpaperID)}
					>
						<img src={wallpaper[preferences.theme.scheme]} alt="" />
					</button>
					<p>{wallpaper.name}</p>
				</div>
			{/each}
		</div>
	</section>
</section>

<style>
	h2 {
		line-height: 1.618;
		font-size: 1.618rem;

		margin: 0 0 1rem 0;
	}

	.container {
		background-color: var(--system-color-light);

		border-radius: inherit;

		display: grid;
		grid-template-rows: auto 1fr;

		min-height: auto;
		height: 100% !important;
		max-height: 100%;

		overflow-y: hidden;
	}

	.titlebar {
		display: flex;
		justify-content: center;

		padding: 0.9rem 1rem;

		width: 100%;

		border-bottom: solid 0.9px hsla(var(--system-color-dark-hsl), 0.3);

		span {
			color: hsla(var(--system-color-dark-hsl), 0.8);
			font-weight: 500;
			font-size: 0.9rem;
			letter-spacing: 0.5px;
		}
	}

	.main-area {
		font-size: 1rem;
		color: var(--system-color-light-contrast);

		height: 100%;
		width: 100%;

		overflow-y: auto;

		display: flex;
		flex-direction: column;
		align-items: center;

		padding: 1rem;

		&::-webkit-scrollbar {
			background-color: transparent;
			width: 18px;
		}

		&::-webkit-scrollbar-thumb {
			background-color: hsla(var(--system-color-dark-hsl), 0.8);
			border: 6px solid transparent;
			border-radius: 16px;
			background-clip: content-box;
			transition: all 200ms;
		}

		&::-webkit-scrollbar-thumb:hover {
			background-color: hsla(var(--system-color-dark-hsl), 1);
		}
	}

	.selected-wallpaper-section {
		display: grid;
		grid-template-columns: 1fr;
		gap: 1rem;

		.image {
			width: 30rem;
			height: auto;

			border-radius: 1rem;

			aspect-ratio: 16 / 10;

			will-change: background-image;

			transition: background-image 150ms ease-in;

			background-repeat: no-repeat;
			background-size: cover;
			background-position: center;
		}

		.info {
			display: flex;
			flex-direction: column;
		}

		h2 {
			margin-bottom: 0;
		}
	}

	.wallpapers {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
		gap: 1rem;

		width: 100%;
		margin-top: 2rem;
	}

	.wallpaper-button {
		width: 100%;
		height: auto;
		aspect-ratio: 16 / 10;

		display: flex;
		flex-direction: column;
		gap: 0.5rem;

		border-radius: 0.75rem;

		button {
			width: 100%;
			height: auto;
			aspect-ratio: 16 / 10;

			display: flex;
			flex-direction: column;
			gap: 0.5rem;

			border-radius: 0.75rem;

			&:hover,
			&:focus-visible {
				img {
					box-shadow: 0 0 0 0.25rem hsla(var(--system-color-primary-hsl), 0.7);
				}
			}
		}

		img {
			width: 100%;
			height: 100%;

			object-fit: cover;

			border-radius: inherit;

			transition: box-shadow 100ms ease-in;
		}

		p {
			width: 100%;
			text-align: center;
		}
	}
</style>
