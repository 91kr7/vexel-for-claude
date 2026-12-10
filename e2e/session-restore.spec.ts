// e2e of the "Sessions" menu of the settings (SessionRestoreSection). The answers of /api/session-restore are faked:
// the choices belong to the e2e server that every spec shares.
import { type Page, expect, test } from '@playwright/test';
import { settingsButton, settingsPopup } from './settings';

const switchNamed = (page: Page, name: string) => settingsPopup(page).getByRole('switch', { name, exact: true });
const restoreSwitch = (page: Page) => switchNamed(page, 'Restore open sessions at startup');
const wslSwitch = (page: Page) => switchNamed(page, 'Start WSL to restore its sessions');
const tab = (page: Page, name: string) => settingsPopup(page).getByRole('tab', { name, exact: true });
const panel = (page: Page) => settingsPopup(page).getByRole('tabpanel', { name: 'Sessions' });

interface FakeServer {
  choices: { enabled: boolean; startDistributions?: boolean };
  saves: unknown[];
  failSaves: boolean;
}

async function fakeServer(page: Page, choices: FakeServer['choices']): Promise<FakeServer> {
  const server: FakeServer = { choices, saves: [], failSaves: false };
  await page.route('**/api/session-restore', async (route) => {
    if (route.request().method() === 'PUT') {
      const change = route.request().postDataJSON() as Partial<FakeServer['choices']>;
      server.saves.push(change);
      if (server.failSaves) return route.fulfill({ status: 500, json: {} });
      server.choices = { ...server.choices, ...change };
    }
    return route.fulfill({ json: server.choices });
  });
  return server;
}

async function openSessionsMenu(page: Page): Promise<void> {
  await settingsButton(page).click();
  await tab(page, 'Sessions').click();
  await expect(panel(page)).toBeVisible();
}

test('with a Linux backend the "Sessions" menu holds the restore switch alone; a click turns it on and it stays on after a reload', async ({ page }) => {
  const server = await fakeServer(page, { enabled: false });
  await page.goto('/');
  await openSessionsMenu(page);
  await expect(panel(page).getByRole('heading', { name: 'Sessions', exact: true })).toBeVisible();
  await expect(restoreSwitch(page)).toBeEnabled();
  await expect(restoreSwitch(page)).toHaveAttribute('aria-checked', 'false');
  await expect(panel(page).getByRole('switch')).toHaveCount(1);
  const hint = panel(page).getByText('The sessions that are open when you quit resume at the next start. Work in progress stops when you quit.', { exact: true });
  await expect(hint).toBeVisible();

  await restoreSwitch(page).click();
  await expect(restoreSwitch(page)).toHaveAttribute('aria-checked', 'true');
  await expect.poll(() => server.saves).toEqual([{ enabled: true }]);

  await page.reload();
  await openSessionsMenu(page);
  await expect(restoreSwitch(page)).toHaveAttribute('aria-checked', 'true');
});

test('with a Windows backend, from the keyboard, the WSL switch works once the restore switch is on', async ({ page }) => {
  const server = await fakeServer(page, { enabled: false, startDistributions: false });
  await page.goto('/');
  await openSessionsMenu(page);
  await expect(wslSwitch(page)).toBeDisabled();
  await expect(panel(page).getByText('Starts a stopped WSL distribution when it had open sessions. When off, those sessions stay in the history.', { exact: true })).toBeVisible();

  const close = settingsPopup(page).getByRole('button', { name: 'Close', exact: true });
  await tab(page, 'Sessions').focus();
  await page.keyboard.press('Tab');
  await expect(restoreSwitch(page)).toBeFocused();
  // The disabled switch is no Tab stop.
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(restoreSwitch(page)).toBeFocused();
  await page.keyboard.press('Space');
  await expect(restoreSwitch(page)).toHaveAttribute('aria-checked', 'true');
  await expect(wslSwitch(page)).toBeEnabled();
  await expect.poll(() => server.saves).toEqual([{ enabled: true }]);

  await page.keyboard.press('Tab');
  await expect(wslSwitch(page)).toBeFocused();
  await expect(async () => {
    // A press during the previous save does nothing.
    if ((await wslSwitch(page).getAttribute('aria-checked')) !== 'true') await page.keyboard.press('Space');
    expect(server.saves).toEqual([{ enabled: true }, { startDistributions: true }]);
  }).toPass();
  await expect(wslSwitch(page)).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
});

test('a failed save puts the switch back with an error', async ({ page }) => {
  const server = await fakeServer(page, { enabled: false });
  server.failSaves = true;
  await page.goto('/');
  await openSessionsMenu(page);
  await restoreSwitch(page).click();
  await expect(settingsPopup(page).getByRole('alert')).toHaveText('Could not save this setting. Try again.');
  await expect(restoreSwitch(page)).toHaveAttribute('aria-checked', 'false');
});
