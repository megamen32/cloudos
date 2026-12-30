import { mount } from 'svelte';
import TerminalApp from './components/apps/Terminal/TerminalApp.svelte';
import { startConnection } from './state/connection.svelte.ts';
import './css/global.css';

mount(TerminalApp, { target: document.getElementById('root') });
void startConnection();
