import { expect, test } from '@playwright/test';
import { uiLogin } from './helpers';

// Reset storage state so logout exercises a full UI login → logout cycle on desktop and mobile.
test.use({ storageState: { cookies: [], origins: [] } });

// the logged-in button clears the JWT from localStorage and flips the UI back to the logged-out page
test('logging out clears the stored jwt and shows the logged-out state', async ({ page }) => {
	await uiLogin(page);
	const version = page.locator('.subinfo .version');
	await expect(version).toHaveText(/^v\d+\.\d+\.\d+/);

	const jwtAfterLogin = await page.evaluate(() => localStorage.getItem('jwt'));
	expect(jwtAfterLogin, 'login must have stored a jwt').toBeTruthy();
	expect(await page.evaluate(() => localStorage.getItem('version'))).toBe((await version.textContent())?.slice(1));

	await page.getByText('Logged In').click();

	await expect(page.getByText('Logged Out')).toBeVisible();
	await expect(version).toHaveCount(0);
	const jwtAfterLogout = await page.evaluate(() => localStorage.getItem('jwt'));
	expect(jwtAfterLogout, 'logout must clear the jwt').toBeNull();
	expect(await page.evaluate(() => localStorage.getItem('version'))).toBeNull();
});
