// Resolve public assets from the desktop origin root.
export function asset(path: string): string {
	const base = import.meta.env.BASE_URL ?? '/';
	const prefix = base.endsWith('/') ? base : `${base}/`;
	return `${prefix}${path.replace(/^\/+/, '')}`;
}
