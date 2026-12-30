export type Point = { x: number; y: number };
export type Size = { width: number; height: number };
export type Rect = Point & Size;
export type Side = 'left' | 'right';
export type Placement = Side | 'maximized' | 'floating';
export type Edge = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';

export const COMPACT_WIDTH = 760;
export const MIN_WIDTH = 320;
export const MIN_HEIGHT = 220;
const INSET = 8;
const SNAP_DISTANCE = 16;

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function fitRect(rect: Rect, desk: Size): Rect {
	const width = clamp(rect.width, Math.min(MIN_WIDTH, desk.width), desk.width);
	const height = clamp(rect.height, Math.min(MIN_HEIGHT, desk.height), desk.height);
	return {
		x: clamp(rect.x, 0, desk.width - width),
		y: clamp(rect.y, 0, desk.height - height),
		width,
		height,
	};
}

export function initialRect(size: Size, desk: Size, index: number): Rect {
	const offset = (index % 5) * 26;
	return fitRect(
		{
			x: Math.round((desk.width - size.width) / 2) + offset - 40,
			y: Math.round((desk.height - size.height) / 3) + offset,
			width: size.width,
			height: size.height,
		},
		desk,
	);
}

export function resizeRect(rect: Rect, edge: Edge, start: Point, pointer: Point, desk: Size): Rect {
	const { x, y, width, height } = fitRect(rect, desk);
	const right = x + width;
	const bottom = y + height;
	const dx = pointer.x - start.x;
	const dy = pointer.y - start.y;
	const minW = Math.min(MIN_WIDTH, desk.width);
	const minH = Math.min(MIN_HEIGHT, desk.height);
	const left = edge.includes('w') ? clamp(x + dx, 0, right - minW) : x;
	const top = edge.includes('n') ? clamp(y + dy, 0, bottom - minH) : y;
	return {
		x: left,
		y: top,
		width: (edge.includes('e') ? clamp(right + dx, x + minW, desk.width) : right) - left,
		height: (edge.includes('s') ? clamp(bottom + dy, y + minH, desk.height) : bottom) - top,
	};
}

export function moveRect(from: Rect, restore: Rect, start: Point, pointer: Point, desk: Size): Rect {
	const fraction = clamp((start.x - from.x) / Math.max(1, from.width), 0, 1);
	const heightOffset = clamp(start.y - from.y, 0, 42);
	const { width, height } = fitRect(restore, desk);
	return fitRect(
		{ x: pointer.x - fraction * width, y: pointer.y - heightOffset, width, height },
		desk,
	);
}

export function snapAt(pointer: Point, desk: Size): Exclude<Placement, 'floating'> | null {
	if (desk.width <= COMPACT_WIDTH) return null;
	if (pointer.y <= SNAP_DISTANCE) return 'maximized';
	if (pointer.x <= SNAP_DISTANCE) return 'left';
	if (pointer.x >= desk.width - SNAP_DISTANCE) return 'right';
	return null;
}

export const opposite = (side: Side): Side => (side === 'left' ? 'right' : 'left');

export function splitAt(x: number, desk: Size): number {
	if (desk.width <= COMPACT_WIDTH) return 0.5;
	const min = Math.max(0.28, (MIN_WIDTH + INSET * 1.5) / desk.width);
	return clamp(x / desk.width, min, 1 - min);
}

export function placedRect(placement: Exclude<Placement, 'floating'>, desk: Size, split: number): Rect {
	if (desk.width <= COMPACT_WIDTH) {
		if (placement === 'maximized') return { x: 0, y: 0, width: desk.width, height: desk.height };
		const height = Math.max(0, Math.floor((desk.height - INSET / 2) / 2));
		const y = placement === 'left' ? 0 : desk.height - height;
		return { x: 0, y, width: desk.width, height };
	}
	const height = Math.max(0, desk.height - 2 * INSET);
	if (placement === 'maximized') {
		return { x: INSET, y: INSET, width: desk.width - 2 * INSET, height };
	}
	const divider = splitAt(split * desk.width, desk) * desk.width;
	const start = placement === 'left' ? INSET : divider + INSET / 2;
	const end = placement === 'left' ? divider - INSET / 2 : desk.width - INSET;
	return { x: start, y: INSET, width: end - start, height };
}

export function rectStyle({ x, y, width, height }: Rect): string {
	return `left:${x}px;top:${y}px;width:${width}px;height:${height}px`;
}
