// The hub owns the slot selection, permissions and the shared mouse.
export type Controller = 'none' | 'you' | 'person' | 'agent';
export type ScreenFrame = { id: string; src: string; width: number; height: number };
export type ScreenState = {
	controller: Controller;
	frame: ScreenFrame | null;
	problem: string | null;
};
export type ScreenPoint = { x: number; y: number };

const controllerLabels: Record<Controller, string> = {
	none: 'Мышь свободна',
	you: 'Управляете вы',
	person: 'Управляет другой человек',
	agent: 'Управляет агент',
};

export function controllerLabel(controller: Controller) {
	return controllerLabels[controller];
}

const problems = new Map([
	['asleep_or_locked', 'Разбудите и разблокируйте машину. Такой экран нельзя снять.'],
	['screen_permission', 'Разрешите запись экрана на самой машине.'],
	['input_permission', 'Разрешите управление на самой машине.'],
	['slot_unavailable', 'На машине недоступна программа управления экраном.'],
	['offline', 'Машина не на связи.'],
]);

function object(value: unknown): Record<string, unknown> {
	return value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};
}

export function opaqueId(value: unknown): string | null {
	return typeof value === 'string' && /^[a-zA-Z0-9._~-]{1,160}$/.test(value) ? value : null;
}

function dimension(value: unknown): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 16_384;
}

function decodeFrame(value: unknown): ScreenFrame | null {
	const { id, mime, data, width, height } = object(value);
	const token = opaqueId(id);
	if (!token || !dimension(width) || !dimension(height) || width * height > 40_000_000) return null;
	if (mime !== 'image/jpeg' && mime !== 'image/png') return null;
	if (typeof data !== 'string' || data.length === 0 || data.length > 8 * 1024 * 1024
		|| data.length % 4 !== 0 || /[^A-Za-z0-9+/=]/.test(data)) return null;
	return { id: token, src: `data:${mime};base64,${data}`, width, height };
}

/** Unknown replies fail closed: never re-use older pixels or a local ownership guess. */
export function screenState(value: unknown): ScreenState | null {
	const { controller, frame, problem } = object(value);
	if (controller !== 'none' && controller !== 'you' && controller !== 'person' && controller !== 'agent') return null;
	if (typeof problem === 'string') {
		return { controller, frame: null, problem: problems.get(problem) ?? 'Экран сейчас недоступен.' };
	}
	if (frame == null) return { controller, frame: null, problem: null };
	const decoded = decodeFrame(frame);
	return decoded ? { controller, frame: decoded, problem: null } : null;
}

type Bounds = { left: number; top: number; width: number; height: number };

/** Coordinates in the actual image, not its black bands or desktop points. */
export function screenPoint(client: ScreenPoint, bounds: Bounds, frame: Pick<ScreenFrame, 'width' | 'height'>): ScreenPoint | null {
	const { left, top, width, height } = bounds;
	if (!dimension(frame.width) || !dimension(frame.height)
		|| ![client.x, client.y, left, top, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null;
	const scale = Math.min(width / frame.width, height / frame.height);
	const x = (client.x - left - (width - frame.width * scale) / 2) / scale;
	const y = (client.y - top - (height - frame.height * scale) / 2) / scale;
	if (x < 0 || y < 0 || x >= frame.width || y >= frame.height) return null;
	return { x: Math.floor(x), y: Math.floor(y) };
}
