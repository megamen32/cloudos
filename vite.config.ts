import { svelte } from '@sveltejs/vite-plugin-svelte';
import UnpluginIcons from 'unplugin-icons/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	// BezHands serves Cloud OS below /cloudos/ on the same origin.
	base: '/cloudos/',

	// Wallpapers stay separate files: an inlined SVG breaks CSS url().
	build: {
		assetsInlineLimit: 0,
		rolldownOptions: { input: { desktop: 'index.html', terminal: 'terminal.html' } },
	},

	plugins: [
		svelte(),

		UnpluginIcons({ autoInstall: true, compiler: 'svelte' }),
	],

	resolve: {
		alias: {
			'🍎': new URL('./src/', import.meta.url).pathname,
		},
	},
	// Vite 8 (Rolldown) minifies JS with its built-in minifier and CSS with
	// lightningcss by default — no explicit build/css config needed.
});
