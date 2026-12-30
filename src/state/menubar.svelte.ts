import { persisted } from './persisted.svelte.ts';

export const should_show_notch = persisted('cloudos:show-notch', false as boolean);
