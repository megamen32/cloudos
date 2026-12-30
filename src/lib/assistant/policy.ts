import { webURL, type Page } from '../site-apps/registry.ts';

export const weather: Page = { title: 'Погода', url: 'https://www.yr.no/', icon: null };

export function assistantAddress(value: unknown): { address: string; src: string; project: string } | null {
	const url = typeof value === 'string' ? webURL(value.trim()) : null;
	if (!url || url.hash || !['/v1.js', '/dev.js'].includes(url.pathname)) return null;
	if (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return null;
	const project = url.searchParams.get('project');
	if (!project || !/^[\w-]{1,64}$/.test(project) || [...url.searchParams].length !== 1) return null;
	const address = url.href;
	url.search = '';
	return { address, src: url.href, project };
}

export function uniqueApp<T extends { title: string }>(apps: T[], name: unknown): T | null {
	if (typeof name !== 'string') return null;
	const wanted = name.trim().toLocaleLowerCase('ru');
	const matches = apps.filter(({ title }) => title.toLocaleLowerCase('ru') === wanted);
	return matches.length === 1 ? matches[0] : null;
}

type Operation = 'click' | 'type';
type Control = { target: number; role: string; name: string; actions: Operation[] };
export type Snapshot = { snapshot: string; nodes: Control[]; truncated: boolean };

export function readSnapshot(value: unknown): Snapshot | null {
	if (!value || typeof value !== 'object') return null;
	const { snapshot, nodes, truncated } = value as Partial<Snapshot>;
	if (typeof snapshot !== 'string' || !/^[a-f0-9-]{36}$/.test(snapshot) || !Array.isArray(nodes)) return null;
	return {
		snapshot,
		truncated: truncated === true,
		nodes: nodes.slice(0, 200).flatMap((node) => {
			if (!node || !Number.isSafeInteger(node.target) || node.target < 1 ||
				typeof node.name !== 'string' || typeof node.role !== 'string' || !Array.isArray(node.actions)) return [];
			return [{
				target: node.target, name: node.name.slice(0, 200), role: node.role.slice(0, 40),
				actions: node.actions.filter((action) => action === 'click' || action === 'type'),
			}];
		}),
	};
}

export function pageAction(snapshot: Snapshot, operation: Operation, target: unknown, text: unknown) {
	const node = snapshot.nodes.find((node) => node.target === target);
	if (!node?.actions.includes(operation) ||
		(operation === 'type' && (typeof text !== 'string' || text.length > 4096))) return null;
	return {
		name: operation === 'click' ? 'browser_click' as const : 'browser_type' as const,
		label: node.name || node.role,
		snapshot: snapshot.snapshot,
		target: node.target,
		...(operation === 'type' && typeof text === 'string' ? { text } : {}),
	};
}
