import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { webkit } from 'playwright';

const output = 'artifacts/webkit';
const desktop = process.env.DESKTOP_URL;
await mkdir(output, { recursive: true });
async function checkConnection(page, width, scheme) {
	const posts = [];
	await page.route('**/defaults.json', (route) => route.fulfill({ status: 404 }));
	await page.route('**/register', async (route) => {
		const request = route.request();
		if (request.method() === 'POST') posts.push(request.url());
		await route.fulfill({
			status: request.method() === 'OPTIONS' ? 204 : 405,
			headers: {
				'Access-Control-Allow-Origin': '*',
				'Access-Control-Allow-Headers': 'content-type',
				'Access-Control-Allow-Methods': 'POST',
			},
		});
	});
	await page.goto(desktop);
	const signIn = page.getByRole('button', { name: 'Войти в BezHands', exact: true });
	const dialog = page.getByRole('dialog');
	const hub = dialog.getByLabel('Адрес BezHands', { exact: true });
	await signIn.click();
	await hub.waitFor();
	assert.equal(await hub.inputValue(), '');
	assert.deepEqual(posts, []);

	const enter = dialog.getByRole('button', { name: 'Войти', exact: true });
	await hub.fill('ftp://hub.example');
	await enter.click();
	await dialog.getByText('Введите адрес BezHands', { exact: false }).waitFor();
	assert.deepEqual(posts, []);

	await hub.fill('hub.example/a/');
	await enter.click();
	const error = dialog.getByText('BezHands не принял подключение.', { exact: true });
	await error.waitFor();
	assert.deepEqual(posts, ['https://hub.example/register']);
	assert.equal(await hub.inputValue(), 'https://hub.example');
	await dialog.getByRole('button', { name: 'Закрыть' }).click();
	await signIn.click();
	await error.waitFor();
	assert.deepEqual(posts, ['https://hub.example/register']);
	await page.screenshot({ path: `${output}/connect-${width}-${scheme}.png`, fullPage: true });
	await dialog.getByRole('button', { name: 'Закрыть' }).click();

	const next = {
		hub: 'https://new.example',
		browser: 'https://browser.example/',
		assistant: 'https://assistant.example/v1.js?project=desk',
		apps: [{ title: 'BezHands', url: 'https://new.example/', icon: null }],
	};
	const fragment = '#setup=' + Buffer.from(JSON.stringify(next)).toString('base64url');
	const showSetup = async (fresh = false) => {
		if (fresh) {
			await page.goto('about:blank');
			await page.goto(desktop + fragment);
		} else await page.evaluate((hash) => { location.hash = hash; }, fragment);
		await dialog.getByText(next.hub, { exact: false }).first().waitFor();
		await dialog.getByText('Будут добавлены в Dock:').waitFor();
		assert.equal(new URL(page.url()).hash, '');
	};
	const storedHub = () => page.evaluate(() => localStorage.getItem('cloudos:hub'));
	const otherAddresses = () => page.evaluate(() =>
		['cloudos:dombrowser', 'cloudos:assistant'].map((key) => localStorage.getItem(key)));
	const before = await otherAddresses();
	await page.evaluate(() => localStorage.setItem('cloudos:bezhands-tokens', '{"access_token":"fixture"}'));
	await showSetup(true);
	assert.equal(await storedHub(), 'https://hub.example');
	assert.deepEqual(await otherAddresses(), before);
	assert.equal(await page.getByRole('button', { name: 'BezHands', exact: true }).count(), 0);
	assert.equal(posts.length, 1);
	await dialog.getByRole('button', { name: 'Отмена' }).click();
	assert.equal(await storedHub(), 'https://hub.example');
	assert.equal(posts.length, 1);

	await showSetup();
	await dialog.getByRole('button', { name: 'Подключить' }).click();
	await error.waitFor();
	assert.equal(await storedHub(), next.hub);
	assert.deepEqual(posts, ['https://hub.example/register', 'https://new.example/register']);
	assert.equal(await page.evaluate(() => localStorage.getItem('cloudos:bezhands-tokens')), null);
	await dialog.getByRole('button', { name: 'Закрыть' }).click();
	const app = page.getByRole('button', { name: 'BezHands', exact: true });
	await app.waitFor();
	if (width === 1300) {
		await page.evaluate(() => document.fonts.ready);
		assert.ok(await labelFits(app), `BezHands label clipped (${scheme})`);
	}

	await page.getByRole('button', { name: 'Настройки' }).click();
	assert.equal(await page.getByLabel('Адрес BezHands', { exact: true }).inputValue(), next.hub);
	assert.equal(await page.getByLabel('Адрес браузера').inputValue(), next.browser);
	assert.equal(await page.getByLabel('Адрес помощника').inputValue(), next.assistant);
	await page.evaluate(() => {
		Object.defineProperty(navigator, 'clipboard', {
			value: { writeText: async (link) => { window.copiedSetup = link; } },
		});
	});
	await page.getByRole('button', { name: 'Скопировать ссылку для другого устройства' }).click();
	await page.getByText('Ссылка скопирована.', { exact: true }).waitFor();
	const copied = await page.evaluate(() => window.copiedSetup);
	assert.deepEqual(JSON.parse(Buffer.from(new URL(copied).hash.slice(7), 'base64url').toString('utf8')), next);
}

function labelFits(button) {
	return button.locator('span').evaluate((label) => {
		const range = document.createRange();
		range.selectNodeContents(label);
		const text = range.getBoundingClientRect();
		const lane = label.closest('[role="list"]').getBoundingClientRect();
		const item = label.closest('button').getBoundingClientRect();
		const box = label.getBoundingClientRect();
		const contains = (outer, inner) =>
			inner.left >= outer.left - 1 && inner.right <= outer.right + 1 &&
			inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1;
		// Range height includes font metrics outside the CSS line box in WebKit.
		return text.width > 0 && label.scrollWidth <= label.clientWidth &&
			text.left >= box.left - 1 && text.right <= box.right + 1 &&
			contains(item, box) && contains(item, text) && contains(lane, box) && contains(lane, text);
	});
}

const browser = await webkit.launch();
try {
	for (const width of [390, 1300]) {
		let lightField;
		for (const scheme of ['light', 'dark']) {
			const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: scheme });
			await checkConnection(page, width, scheme);
			await page.evaluate(() => document.fonts.ready);
			const fits = await labelFits(page.getByRole('button', { name: 'Настройки' }));
			assert.ok(fits, `Dock label clipped at ${width}px (${scheme})`);

			const field = page.locator('#browser-address');
			const background = await field.evaluate((element) => {
				const canvas = document.createElement('canvas');
				const ctx = canvas.getContext('2d');
				const color = getComputedStyle(element).backgroundColor;
				ctx.fillStyle = color;
				ctx.fillRect(0, 0, 1, 1);
				const [r, g, b, alpha] = ctx.getImageData(0, 0, 1, 1).data;
				return { color, lightness: 0.2126 * r + 0.7152 * g + 0.0722 * b, alpha };
			});
			assert.ok(background.alpha, `Settings field has no background at ${width}px (${scheme})`);
			if (scheme === 'light') lightField = background;
			else assert.ok(background.lightness < lightField.lightness,
				`Settings field is not darker at ${width}px (${background.color} vs ${lightField.color})`);

			await page.screenshot({ path: `${output}/webkit-${width}-${scheme}.png`, fullPage: true });
			await page.close();
		}
	}
} finally {
	await browser.close();
}
