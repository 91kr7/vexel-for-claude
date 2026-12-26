// e2e of plan-unified_ui, batch projects-and-start: the filters of the projects and the "⋯" menu of a project, on the PC and on the phone.
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { type Page, expect, test } from '@playwright/test';
import { currentView, pageSettled } from './motion';
import { type OwnServer, startOwnServer } from './own-server';
import { chooseInProjectMenu, projectActions, sessionMenu } from './session-menu';

let server: OwnServer;

test.beforeEach(async () => {
  server = await startOwnServer('project-menu');
});

test.afterEach(async () => {
  await server.stop();
});

const railButton = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name, exact: true });
const panel = (page: Page) => page.getByRole('region', { name: 'Session List' });
const rows = (page: Page) => panel(page).locator('.project-row');
const row = (page: Page, name: string) => rows(page).filter({ has: page.getByText(name, { exact: true }) });
const item = (page: Page, name: string) => panel(page).locator('li').filter({ has: page.locator('.project-row').getByText(name, { exact: true }) });
const shown = (page: Page) => rows(page).evaluateAll((all) => all.map((el) => el.querySelector('.project-row-path')!.textContent!.split('/').pop()));
const filter = (page: Page, name: 'All' | 'Favorites') => panel(page).getByRole('group', { name: 'Filter Projects' }).getByRole('button', { name, exact: true });
const search = (page: Page) => panel(page).getByRole('textbox', { name: 'Search projects' });
const nameDialog = (page: Page) => page.getByRole('dialog', { name: 'New session', exact: true });
const resume = (page: Page) => page.getByRole('dialog', { name: 'Resume Session' });
const terminal = (page: Page) => currentView(page).locator('.xterm-rows');

/** alpha, bravo and charlie, alpha the most recent, with two sessions in bravo. */
async function openThreeProjects(page: Page): Promise<void> {
  await server.pastSession('alpha', 'alpha-1', 'Task of alpha', 1);
  await server.pastSession('bravo', 'bravo-1', 'Task of bravo', 2);
  await server.pastSession('bravo', 'bravo-2', 'Old task of bravo', 40);
  await server.pastSession('charlie', 'charlie-1', 'Task of charlie', 3);
  await page.goto(server.url);
  await railButton(page, 'Projects').click();
  await expect.poll(() => shown(page)).toEqual(['alpha', 'bravo', 'charlie']);
}

async function deleteFolder(name: string): Promise<void> {
  await rm(path.join(server.home, name), { recursive: true });
}

/** The Resume window as the navigation opens it: no search, no filter, no selection, every session. */
async function expectFreshResume(page: Page): Promise<void> {
  await expect(resume(page).getByRole('radio')).toHaveCount(4);
  await expect(resume(page).getByRole('textbox', { name: 'Search Past Sessions' })).toHaveValue('');
  await expect(resume(page).getByRole('button', { name: 'Only Favorites', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(resume(page).getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(resume(page).getByRole('button', { name: 'Resume', exact: true })).toBeDisabled();
}

// plan-unified_ui/REQ-37, REQ-38 — scenario "the user finds a favourite project"
test('"Favorites" shows the favorite projects, alone and with the search, and stays while the user looks at the sessions', async ({ page }) => {
  await openThreeProjects(page);
  await filter(page, 'Favorites').click();
  await expect(panel(page)).toContainText('No favorite projects');
  await filter(page, 'All').click();
  await chooseInProjectMenu(page, 'charlie', 'Add to favorites');
  await expect.poll(() => shown(page)).toEqual(['charlie', 'alpha', 'bravo']);
  await chooseInProjectMenu(page, 'bravo', 'Add to favorites');
  await expect.poll(() => shown(page)).toEqual(['bravo', 'charlie', 'alpha']);

  await filter(page, 'Favorites').click();
  await expect(filter(page, 'Favorites')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => shown(page)).toEqual(['bravo', 'charlie']);
  await search(page).fill('CHAR');
  await expect.poll(() => shown(page)).toEqual(['charlie']);
  await search(page).fill('alpha');
  await expect(panel(page)).toContainText('No favorite projects match "alpha"');
  await filter(page, 'All').click();
  await expect.poll(() => shown(page)).toEqual(['alpha']);
  await filter(page, 'Favorites').click();

  await railButton(page, 'Sessions').click();
  await railButton(page, 'Projects').click();
  await expect(search(page), 'each opening starts with an empty search').toHaveValue('');
  await expect(filter(page, 'Favorites')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => shown(page)).toEqual(['bravo', 'charlie']);
});

// plan-unified_ui/REQ-37, REQ-88, ProjectList "Focus"
test('with "Favorites" on, a row that loses its star from the keyboard leaves, and the focus goes to the next row, then to the list', async ({ page }) => {
  await openThreeProjects(page);
  await chooseInProjectMenu(page, 'charlie', 'Add to favorites');
  await chooseInProjectMenu(page, 'bravo', 'Add to favorites');
  await expect.poll(() => shown(page)).toEqual(['bravo', 'charlie', 'alpha']);
  await search(page).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(filter(page, 'Favorites')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => shown(page)).toEqual(['bravo', 'charlie']);

  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(item(page, 'bravo').getByRole('button', { name: 'Remove Favorite', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(row(page, 'charlie')).toBeFocused();
  await chooseInProjectMenu(page, 'charlie', 'Remove from favorites');
  await expect(panel(page)).toContainText('No favorite projects');
  expect(await panel(page).evaluate((el) => el.contains(document.activeElement)), 'the focus stays in the list').toBe(true);
});

// plan-unified_ui/REQ-18, REQ-40, REQ-42
test('"New session" in the menu asks for the name, gives the focus back on "Cancel", and starts the named session in that folder', async ({ page }) => {
  await openThreeProjects(page);
  await projectActions(page, 'bravo').click();
  await pageSettled(page);
  await expect(sessionMenu(page).locator('.menu-item')).toHaveText(['New session', 'Resume a session', 'Add to favorites', 'Remove from the list']);
  const opener = (await projectActions(page, 'bravo').boundingBox())!;
  const menu = (await sessionMenu(page).boundingBox())!;
  expect(Math.abs(menu.y - (opener.y + opener.height)), 'the menu is near its button').toBeLessThan(40);
  expect(menu.x).toBeLessThanOrEqual(opener.x + opener.width);
  expect(menu.x + menu.width).toBeGreaterThanOrEqual(opener.x);

  await sessionMenu(page).getByRole('button', { name: 'New session', exact: true }).click();
  await expect(nameDialog(page)).toContainText(path.join(server.home, 'bravo'));
  await expect(nameDialog(page).getByRole('textbox', { name: 'Session name' })).toBeFocused();
  await nameDialog(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(nameDialog(page)).toHaveCount(0);
  await expect(projectActions(page, 'bravo')).toBeFocused();

  await chooseInProjectMenu(page, 'bravo', 'New session');
  await page.keyboard.type('Release notes');
  await page.keyboard.press('Enter');
  await expect(terminal(page)).toContainText(`CWD:${path.join(server.home, 'bravo')}`);
  await expect(currentView(page).locator('.session-header')).toContainText('Release notes');
});

// plan-unified_ui/REQ-18, REQ-40, REQ-43 — scenario "the user opens Resume from a project"
test('"Resume a session" opens the Resume window centred, with an empty search and every session, and gives the focus back', async ({ page }) => {
  await openThreeProjects(page);
  await railButton(page, 'Resume').click();
  await resume(page).getByRole('textbox', { name: 'Search Past Sessions' }).fill('charlie');
  await expect(resume(page).getByRole('radio')).toHaveCount(1);
  await resume(page).getByRole('button', { name: 'Only Favorites', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(resume(page)).toHaveCount(0);

  await chooseInProjectMenu(page, 'bravo', 'Resume a session');
  await expectFreshResume(page);
  await pageSettled(page);
  const frame = (await resume(page).boundingBox())!;
  const { width, height } = page.viewportSize()!;
  expect(frame.x + frame.width / 2, 'centred').toBeCloseTo(width / 2, 0);
  expect(frame.y + frame.height / 2, 'centred').toBeCloseTo(height / 2, 0);
  await page.keyboard.press('Escape');
  await expect(resume(page)).toHaveCount(0);
  await expect(projectActions(page, 'bravo')).toBeFocused();
});

// plan-unified_ui/REQ-40, REQ-88: a menu that closes gives the focus back, also when its row moves
test('the favorite entry moves the project to the top and keeps the focus on its "⋯"; Esc and a click outside close the menu', async ({ page }) => {
  await openThreeProjects(page);
  await projectActions(page, 'charlie').focus();
  await page.keyboard.press('Enter');
  await expect(sessionMenu(page).getByRole('button', { name: 'New session', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect.poll(() => shown(page)).toEqual(['charlie', 'alpha', 'bravo']);
  await expect(item(page, 'charlie').getByRole('button', { name: 'Remove Favorite', exact: true })).toHaveCount(1);
  await expect(projectActions(page, 'charlie')).toBeFocused();

  for (const close of [() => page.keyboard.press('Escape'), () => page.mouse.click(900, 600)]) {
    await projectActions(page, 'charlie').click();
    await expect(sessionMenu(page).getByRole('button', { name: 'Remove from favorites', exact: true })).toBeVisible();
    await close();
    await expect(sessionMenu(page)).toHaveCount(0);
    await expect(projectActions(page, 'charlie')).toBeFocused();
  }
  expect(await shown(page)).toEqual(['charlie', 'alpha', 'bravo']);
});

// plan-unified_ui/REQ-44, REQ-40 — scenario "the folder of a project is gone"
test('a project with a missing folder says so and starts no session, and the other entries of its menu work', async ({ page }) => {
  await openThreeProjects(page);
  await deleteFolder('charlie');
  await page.reload();
  await railButton(page, 'Projects').click();
  await expect(row(page, 'charlie')).toContainText('Folder not found');
  await row(page, 'charlie').click({ force: true });
  await expect(nameDialog(page)).toHaveCount(0);

  await projectActions(page, 'charlie').click();
  await expect(sessionMenu(page).getByRole('button', { name: 'New session', exact: true })).toBeDisabled();
  await sessionMenu(page).getByRole('button', { name: 'Resume a session', exact: true }).click();
  await expectFreshResume(page);
  await page.keyboard.press('Escape');
  await expect(resume(page)).toHaveCount(0);
  await chooseInProjectMenu(page, 'charlie', 'Add to favorites');
  await expect.poll(() => shown(page)).toEqual(['charlie', 'alpha', 'bravo']);
  await chooseInProjectMenu(page, 'charlie', 'Remove from the list');
  await expect.poll(() => shown(page)).toEqual(['alpha', 'bravo']);
  await expect(row(page, 'alpha')).toBeFocused();
});

test.describe('on the phone', () => {
  test.use({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });

  // plan-unified_ui/REQ-19, REQ-39, REQ-42, REQ-43
  test('the star is before "⋯", and the menu, the name prompt and Resume are sheets from the bottom', async ({ page }) => {
    await openThreeProjects(page);
    const expectSheet = async (sheet: ReturnType<typeof resume>) => {
      await expect(sheet).toBeVisible();
      await pageSettled(page);
      const frame = (await sheet.boundingBox())!;
      expect(frame.width, 'takes the width').toBeGreaterThanOrEqual(374);
      expect(frame.y + frame.height, 'reaches the bottom').toBeCloseTo(667, 0);
      expect(frame.y).toBeGreaterThanOrEqual(0);
    };
    await pageSettled(page);
    const star = item(page, 'bravo').getByRole('button', { name: 'Mark as Favorite', exact: true });
    expect(await star.evaluate((el) => el.checkVisibility({ opacityProperty: true })), 'an unmarked star shows on the phone').toBe(true);
    const starBox = (await star.boundingBox())!;
    expect(starBox.x + starBox.width).toBeLessThanOrEqual((await projectActions(page, 'bravo').boundingBox())!.x + 1);

    await projectActions(page, 'bravo').tap();
    await expectSheet(sessionMenu(page));
    await sessionMenu(page).getByRole('button', { name: 'Resume a session', exact: true }).tap();
    await expectSheet(resume(page));
    await expectFreshResume(page);
    await resume(page).getByRole('button', { name: 'Close (Esc)', exact: true }).tap();
    await expect(resume(page)).toHaveCount(0);

    await projectActions(page, 'bravo').tap();
    await sessionMenu(page).getByRole('button', { name: 'New session', exact: true }).tap();
    await expectSheet(nameDialog(page));
    await nameDialog(page).getByRole('button', { name: 'Start Session', exact: true }).tap();
    await expect(terminal(page)).toContainText('READY');
  });
});
