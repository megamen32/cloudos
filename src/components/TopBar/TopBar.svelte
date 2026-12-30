<script lang="ts">
	import ActionCenterToggle from './ActionCenterToggle.svelte';
	import MenuBar from './MenuBar.svelte';
	import TopBarTime from './TopBarTime.svelte';
</script>

<header>
	<MenuBar />

	<span style:flex="1 1 auto"></span>

	<ActionCenterToggle />

	<span class="clock"><TopBarTime /></span>
</header>

<style>
	header {
		display: flex;
		align-items: center;

		position: relative;
		z-index: 100;

		width: 100%;
		height: 1.8rem;

		background-color: hsla(var(--system-color-light-hsl), 0.3);

		color: var(--system-color-light-contrast);
		fill: var(--system-color-light-contrast);

		.clock {
			font-weight: 500;
			font-size: 0.8rem;
			font-family: var(--system-font-family);

			letter-spacing: 0.3px;

			position: relative;

			margin-inline-end: 8px;
			white-space: nowrap;

			text-shadow: 0 0 1px hsla(0, 0%, 0%, 0.1);
		}
	}

	header::before {
		content: '';

		width: inherit;
		height: inherit;

		position: fixed;
		left: 0;
		top: 0;

		z-index: -1;
		pointer-events: none;
		backdrop-filter: blur(12px);
	}

</style>
