import { expect, test } from '@playwright/test';
import { clearEntries, openEntries, seedKnownEntries, uiLogin } from './helpers';

test('subinfo shows actual latest GPS, available address and deterministic age/fetch timing', async ({ page, request }, testInfo) => {
	clearEntries();
	await uiLogin(page);
	// One real road-coordinate write, not retries against the external geocoder.
	const [latest] = await seedKnownEntries(page, request, [{ lat: 50, lon: 8, timestamp: Date.now() - 60000 }]);
	const now = Math.max(latest.time.created, latest.time.recieved) + 120000;
	await page.clock.setFixedTime(now);
	const entry = (await openEntries(page)).at(-1)!;
	expect(entry.index).toBe(latest.index);
	const subinfo = page.locator('.subinfo');
	await expect(subinfo.getByText('GPS:', { exact: true })).toBeVisible();
	await expect(subinfo.locator('a.info')).toHaveText(`${entry.lat} / ${entry.lon}`);
	const seconds = Math.floor((now - entry.time.created) / 1000);
	const minutes = Math.round(seconds / 60);
	const hours = Math.round(seconds / 3600);
	const days = Math.round(seconds / 86400);
	const months = Math.round(seconds / 2592000);
	const [count, unit] = minutes < 60 ? [minutes, 'minute'] : hours < 24 ? [hours, 'hour']
		: days < 30 ? [days, 'day'] : months < 12 ? [months, 'month'] : [Math.round(seconds / 31536000), 'year'];
	await expect(subinfo.locator('span.info').last()).toHaveText(`${count} ${unit}${count === 1 ? '' : 's'} ago`);
	if (entry.address) {
		await expect(subinfo.locator('span.info')).toHaveCount(2);
		await expect(subinfo.locator('span.info').first()).toHaveText(entry.address);
		await expect(subinfo.locator('span.info').first()).toBeVisible();
	} else {
		await expect(subinfo.locator('span.info')).toHaveCount(1);
		const description = 'Latest entry has no address after one road-coordinate write; address rendering was NOT exercised. Cover deterministically in the component suite.';
		testInfo.annotations.push({ type: 'address-coverage-gap', description });
		console.warn(description);
	}
	const version = subinfo.locator('.version');
	await expect(version).toHaveText(/^v\d+\.\d+\.\d+/);
	const layout = await subinfo.evaluate(element => {
		const bar = element.getBoundingClientRect();
		const start = element.closest('.start')!;
		const map = start.querySelector('.map')!.getBoundingClientRect();
		const images = start.querySelector('.images')!;
		const imagesRect = images.getBoundingClientRect();
		const details = element.querySelector('.subinfo-details')!.getBoundingClientRect();
		const version = element.querySelector('.version')!.getBoundingClientRect();
		return {
			rightGap: bar.right - version.right,
			paddingRight: parseFloat(getComputedStyle(element).paddingRight),
			centerDifference: (details.top + details.height / 2) - (version.top + version.height / 2),
			mapBottom: map.bottom,
			barTop: bar.top,
			barBottom: bar.bottom,
			barRight: bar.right,
			startRight: start.getBoundingClientRect().right,
			imagesVisible: getComputedStyle(images).display !== 'none',
			imagesLeft: imagesRect.left,
			imagesBottom: imagesRect.bottom,
		};
	});
	expect(layout.rightGap).toBeCloseTo(layout.paddingRight, 0);
	expect(layout.centerDifference).toBeCloseTo(0, 0);
	expect(layout.barTop).toBeCloseTo(layout.mapBottom, 0);
	if (layout.imagesVisible) {
		expect(layout.barRight).toBeCloseTo(layout.imagesLeft, 0);
		expect(layout.imagesBottom).toBeCloseTo(layout.barBottom, 0);
		expect(layout.imagesBottom).toBeGreaterThan(layout.barTop);
	} else {
		expect(layout.barRight).toBeCloseTo(layout.startRight, 0);
	}
	const progress = subinfo.getByRole('progressbar');
	await expect(progress).toBeVisible();
	await expect(progress).toHaveAttribute('aria-valuenow', '0');
	await page.clock.setFixedTime(now + 27500);
	await expect(progress).toHaveAttribute('aria-valuenow', '50');
});
