import { mount } from 'svelte';
import Desktop from './components/Desktop/Desktop.svelte';
import './css/global.css';
import { startConnection } from './state/connection.svelte.ts';
import { loadDeskDefaults, takeSetupLink } from './state/defaults.svelte.ts';

takeSetupLink();
await loadDeskDefaults();

const desktop = mount(Desktop, {
	target: document.getElementById('root'),
});

void startConnection();

export default desktop;
