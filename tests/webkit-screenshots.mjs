import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { webkit } from 'playwright';

const output = 'artifacts/webkit';
const desktop = 'http://127.0.0.1:4173/cloudos/';
await mkdir(output, { recursive: true });
const browser = await webkit.launch();
try {
	for (const width of [390, 1300]) {
		let lightField;
		for (const scheme of ['light', 'dark']) {
			const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: scheme });
			await page.goto(desktop, { waitUntil: 'networkidle' });
			const settings = page.getByRole('button', { name: 'Настройки' });
			await settings.click();
			const fits = await settings.locator('span').evaluate((label) => {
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
				return text.width > 0 && text.left >= box.left - 1 && text.right <= box.right + 1 &&
					contains(item, box) && contains(item, text) && contains(lane, box) && contains(lane, text);
			});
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
