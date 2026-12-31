/** Accept an origin or a pasted BezHands page address, never a relative URL. */
export function hubAddress(value: unknown): string {
	if (typeof value !== 'string') return '';
	const raw = value.trim();
	if (!raw || raw.length > 4096 || /[\s\\]/.test(raw)) return '';
	const explicit = /^https?:\/\/[^/?#]/i.test(raw);
	const bare = /^(?:[\p{L}\p{N}_.-]+|\[[a-f\d:]+\])(?::\d+)?(?:[/?#]|$)/iu.test(raw);
	if (!explicit && !bare) return '';
	try {
		const url = new URL(explicit ? raw : `https://${raw}`);
		return url.username || url.password ? '' : url.origin;
	} catch {
		return '';
	}
}
