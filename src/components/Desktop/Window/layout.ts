import { opposite } from './geometry.ts';
import type { Placement, Rect, Side } from './geometry.ts';

type WindowEntry = {
	status: 'open' | 'minimized' | 'closed';
	placement: Placement;
	floating?: Rect;
};

export type Layout<ID extends string> = {
	order: ID[];
	windows: Partial<Record<ID, WindowEntry>>;
	split: number;
};

export type WindowAction<ID extends string> =
	| { type: 'open'; id: ID; floating?: Rect }
	| { type: 'focus' | 'minimize' | 'close'; id: ID }
	| { type: 'place'; id: ID; placement: Placement; floating?: Rect }
	| { type: 'split'; ratio: number };

const defaults: WindowEntry = { status: 'closed', placement: 'floating' };

export const visibleWindows = <ID extends string>(layout: Layout<ID>) =>
	layout.order.filter((id) => layout.windows[id]?.status === 'open');

export const atSide = <ID extends string>(layout: Layout<ID>, side: Side) =>
	visibleWindows(layout).find((id) => layout.windows[id]?.placement === side);

/** On a phone, use both panes only while the pair (or its picker) is in front. */
export function compactPanes<ID extends string>(layout: Layout<ID>, active?: ID, picker?: { anchor: ID; side: Side } | null) {
	if (picker && picker.anchor === active) return [picker.anchor];
	const left = atSide(layout, 'left');
	const right = atSide(layout, 'right');
	return left && right && (active === left || active === right) ? [left, right] : [];
}

export function candidates<ID extends string>(layout: Layout<ID>, ids: ID[], anchor: ID) {
	const open = [...layout.order].reverse().filter((id) => {
		const status = layout.windows[id]?.status;
		return id !== anchor && (status === 'open' || status === 'minimized');
	});
	return { open, other: ids.filter((id) => id !== anchor && !open.includes(id)) };
}

export function updateLayout<ID extends string>(layout: Layout<ID>, action: WindowAction<ID>): Layout<ID> {
	if (action.type === 'split') return { ...layout, split: action.ratio };

	const { id } = action;
	const entry = layout.windows[id] ?? defaults;
	const bringToFront = () => layout.order.at(-1) === id
		? layout.order : [...layout.order.filter((key) => key !== id), id];
	const withEntry = (next: WindowEntry, order = layout.order): Layout<ID> => ({
		...layout,
		order,
		windows: { ...layout.windows, [id]: next },
	});

	switch (action.type) {
		case 'focus':
			if (entry.status !== 'open' || layout.order.at(-1) === id) return layout;
			return { ...layout, order: bringToFront() };
		case 'open': {
			const occupied = (entry.placement === 'left' || entry.placement === 'right')
				&& visibleWindows(layout).some((key) => key !== id && layout.windows[key]?.placement === entry.placement);
			return withEntry(
				{
					...entry,
					status: 'open',
					placement: occupied ? 'floating' : entry.placement,
					floating: entry.floating ?? action.floating,
				},
				bringToFront(),
			);
		}
		case 'close':
		case 'minimize':
			return withEntry({ ...entry, status: action.type === 'close' ? 'closed' : 'minimized' });
		case 'place': {
			const { placement, floating } = action;
			const next = withEntry(
				{ ...entry, status: 'open', placement, floating: floating ?? entry.floating },
				bringToFront(),
			);
			if (placement !== 'left' && placement !== 'right') return next;

			const occupied = atSide(layout, placement);
			const companion = atSide(layout, opposite(placement));
			if (occupied && occupied !== id) {
				next.windows[occupied] = { ...layout.windows[occupied], placement: 'floating' };
			}
			if (companion && companion !== id) {
				next.order = [...next.order.filter((key) => key !== id && key !== companion), companion, id];
			}
			if (!companion || companion === id) next.split = 0.5;
			return next;
		}
	}
}
