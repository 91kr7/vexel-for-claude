// e2e of plan-windows_native, batch windows-window, in the browser: the first-start look follows the backend platform
// signal (BackendPlatformRoute, WebEntry, LookStore). A routed signal stands in for a Windows backend on the other platforms.
import { type Page, expect, test } from '@playwright/test';
import { chooseInSettings, settingsButton, settingsPopup } from './settings';

const LOOK_KEY = 'ai-client.look';
const SIGNAL = '/api/backend-platform.js';
const thisBackend = process.platform === 'win32' ? 'windows' : 'other';

const root = (page: Page) => page.locator('html');
const savedLook = (page: Page) => page.evaluate((key) => localStorage.getItem(key), LOOK_KEY);

/** Answers the signal as a backend on `platform` would. */
async function backendOn(page: Page, platform: 'windows' | 'other'): Promise<void> {
  await page.route(`**${SIGNAL}`, (route) =>
    route.fulfill({
      status: 200,
      headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' },
      body: `document.documentElement.setAttribute('data-backend-platform', '${platform}');\n`,
    }),
  );
}

/** Records every value the root `data-look` mark takes from the very start of the document. */
async function recordLookMarks(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const marks: (string | null)[] = [];
    (window as unknown as { lookMarks: (string | null)[] }).lookMarks = marks;
    new MutationObserver(() => marks.push(document.documentElement.getAttribute('data-look'))).observe(document, {
      attributes: true,
      attributeFilter: ['data-look'],
      subtree: true,
    });
  });
}
const lookMarks = (page: Page) => page.evaluate(() => (window as unknown as { lookMarks: (string | null)[] }).lookMarks);

async function expectChosenLook(page: Page, name: 'macOS' | 'Windows 11'): Promise<void> {
  await settingsButton(page).click();
  const popup = settingsPopup(page);
  await popup.getByRole('tab', { name: 'Appearance', exact: true }).click();
  await expect(popup.getByRole('radio', { name, exact: true })).toBeChecked();
  await popup.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(popup).toHaveCount(0);
  await expect(page.locator('.modal-backdrop')).toHaveCount(0);
}

test.describe('First-start look and the backend platform', () => {
  // plan-windows_native/REQ-25, REQ-29: the real backend of this run marks its own platform, and the first look follows it
  test('the real backend signal loads with no Origin, marks the platform of the backend and gives its start look', async ({ page }) => {
    const signal = page.waitForResponse((response) => new URL(response.url()).pathname === SIGNAL);
    await recordLookMarks(page);
    await page.goto('/');
    const response = await signal;
    expect(response.status()).toBe(200);
    expect(response.request().headers().origin, 'a classic script sends no Origin').toBeUndefined();
    await expect(settingsButton(page)).toBeVisible();
    await expect(root(page)).toHaveAttribute('data-backend-platform', thisBackend);
    const expected = thisBackend === 'windows' ? 'windows11' : 'vexel';
    await expect(root(page)).toHaveAttribute('data-look', expected);
    expect(new Set(await lookMarks(page)), 'the page never carries the other look first').toEqual(new Set([expected]));
    expect(await savedLook(page), 'nothing saved before a choice').toBeNull();
  });

  // plan-windows_native/REQ-25: first start with a Windows backend
  test('a Windows backend with no saved look shows the Windows 11 look from the first mark, and the settings show "Windows 11"', async ({ page }) => {
    await backendOn(page, 'windows');
    await recordLookMarks(page);
    await page.goto('/');
    await expect(settingsButton(page)).toBeVisible();
    await expect(root(page)).toHaveAttribute('data-look', 'windows11');
    expect(new Set(await lookMarks(page))).toEqual(new Set(['windows11']));
    await expectChosenLook(page, 'Windows 11');
    expect(await savedLook(page)).toBeNull();
  });

  // plan-windows_native/REQ-29: Linux, WSL and macOS backends keep the three-dots look at first start
  test('a backend that is not Windows with no saved look shows the three-dots look, and the settings show "macOS"', async ({ page }) => {
    await backendOn(page, 'other');
    await recordLookMarks(page);
    await page.goto('/');
    await expect(settingsButton(page)).toBeVisible();
    await expect(root(page)).toHaveAttribute('data-look', 'vexel');
    expect(new Set(await lookMarks(page))).toEqual(new Set(['vexel']));
    await expectChosenLook(page, 'macOS');
  });

  // plan-windows_native/REQ-28: the switch to the three-dots look and back, kept after a reload
  test('with a Windows backend the user switches to "macOS" and back, and each choice stays after a reload', async ({ page }) => {
    await backendOn(page, 'windows');
    await page.goto('/');
    await expect(root(page)).toHaveAttribute('data-look', 'windows11');

    await chooseInSettings(page, 'macOS');
    await expect(root(page)).toHaveAttribute('data-look', 'vexel');
    expect(await savedLook(page)).toBe('vexel');
    await recordLookMarks(page);
    await page.reload();
    await expect(settingsButton(page)).toBeVisible();
    await expect(root(page)).toHaveAttribute('data-look', 'vexel');
    expect(new Set(await lookMarks(page)), 'the saved look wins over the Windows start look').toEqual(new Set(['vexel']));

    await chooseInSettings(page, 'Windows 11');
    await expect(root(page)).toHaveAttribute('data-look', 'windows11');
    await page.reload();
    await expect(settingsButton(page)).toBeVisible();
    await expect(root(page)).toHaveAttribute('data-look', 'windows11');
    expect(await savedLook(page)).toBe('windows11');
  });

  // plan-windows_native/REQ-28, REQ-29: a saved Windows 11 look stays on a backend that is not Windows
  test('a saved Windows 11 look wins over a backend that is not Windows', async ({ page }) => {
    await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [LOOK_KEY, 'windows11'] as const);
    await backendOn(page, 'other');
    await page.goto('/');
    await expect(settingsButton(page)).toBeVisible();
    await expect(root(page)).toHaveAttribute('data-look', 'windows11');
  });

  // WebEntry: an unknown saved value gives the start look of the backend
  test('an unknown saved value with a Windows backend shows the Windows 11 look', async ({ page }) => {
    await page.addInitScript((key) => localStorage.setItem(key, 'aero'), LOOK_KEY);
    await backendOn(page, 'windows');
    await page.goto('/');
    await expect(settingsButton(page)).toBeVisible();
    await expect(root(page)).toHaveAttribute('data-look', 'windows11');
  });

  // WebEntry: a failed load of the signal leaves no mark, so the page keeps the three-dots look
  test('a failed load of the signal leaves no platform mark and shows the three-dots look', async ({ page }) => {
    await page.route(`**${SIGNAL}`, (route) => route.abort());
    await page.goto('/');
    await expect(settingsButton(page)).toBeVisible();
    await expect(root(page)).not.toHaveAttribute('data-backend-platform', /.*/);
    await expect(root(page)).toHaveAttribute('data-look', 'vexel');
  });
});
