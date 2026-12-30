import { mkdir } from 'node:fs/promises';
import { webkit } from 'playwright';

const output = 'artifacts/webkit';
await mkdir(output, { recursive: true });
const browser = await webkit.launch();
for (const width of [390, 1300]) for (const scheme of ['light', 'dark']) {
	const page = await browser.newPage({ viewport: { width, height: 900 }, colorScheme: scheme });
	await page.goto('http://127.0.0.1:4173/cloudos/', { waitUntil: 'networkidle' });
	await page.getByRole('button', { name: 'Настройки' }).click();
	const label = page.getByRole('button', { name: 'Настройки' }).locator('span');
	const box = await label.boundingBox();
	if (!box || box.x < 0 || box.x + box.width > width) throw new Error(`Dock label clipped at ${width}px (${scheme})`);
	const field = page.locator('#browser-address');
	await field.waitFor();
	if (scheme === 'dark') {
		const color = await field.evaluate((element) => getComputedStyle(element).backgroundColor);
		if (color === 'rgb(255, 255, 255)') throw new Error('Settings field remains white in dark theme');
	}
	await page.screenshot({ path: `${output}/webkit-${width}-${scheme}.png`, fullPage: true });
	await page.close();
}
await browser.close();
