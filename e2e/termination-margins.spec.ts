// e2e of plan-popup_glass, batch termination-margins: nothing crosses the border of the termination confirmations.
// The process confirmation is only opened and cancelled: the e2e server is the instance it names.
/// <reference lib="dom" />
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, expect, test } from '@playwright/test';
import { chooseInSessionMenu } from './session-menu';
import { settingsButton, settingsPopup } from './settings';

let projectsRoot: string;
const createdIds: string[] = [];

test.beforeAll(async () => {
  projectsRoot = await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-termination-margins-'));
});

test.afterAll(async () => {
  await rm(projectsRoot, { recursive: true, force: true });
});

test.afterEach(async ({ request }) => {
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
});

const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entry = (page: Page, folder: string) => list(page).getByRole('button').filter({ has: page.getByTitle(folder, { exact: true }) });
const terminal = (page: Page) => page.locator('.xterm-rows');
const sessionConfirmation = (page: Page) => page.getByRole('alertdialog', { name: 'Terminate the Session?' });
const processConfirmation = (page: Page) => page.getByRole('alertdialog', { name: 'Terminate the Process?' });
const processRows = (page: Page) =>
  settingsPopup(page).getByRole('region', { name: 'Process List' }).getByRole('list', { name: 'Processes' }).getByRole('listitem');

/** Text and buttons of the frame outside its border box, or cut by an overflow. */
const crossings = (frame: Locator) =>
  frame.evaluate((el) => {
    const outer = el.getBoundingClientRect();
    const found: string[] = [];
    const check = (box: DOMRect, what: string) => {
      if (box.width === 0 || box.height === 0) return;
      const left = box.left - outer.left;
      const right = outer.right - box.right;
      const top = box.top - outer.top;
      const bottom = outer.bottom - box.bottom;
      if (Math.min(left, right, top, bottom) < -0.5)
        found.push(`${what}: left ${left.toFixed(1)}, right ${right.toFixed(1)}, top ${top.toFixed(1)}, bottom ${bottom.toFixed(1)}`);
    };
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent?.trim();
      if (!text) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const box of range.getClientRects()) check(box, `text "${text.slice(0, 30)}"`);
    }
    for (const button of el.querySelectorAll('button')) check(button.getBoundingClientRect(), `button "${button.textContent?.trim()}"`);
    for (const node of el.querySelectorAll<HTMLElement>('*')) {
      if (node.scrollWidth > node.clientWidth + 1 && getComputedStyle(node).overflowX !== 'visible')
        found.push(`${node.className.toString()} cuts its text: ${node.scrollWidth} > ${node.clientWidth}`);
    }
    return found;
  });

async function openWorkingSession(page: Page, request: APIRequestContext, name: string): Promise<void> {
  const folder = path.join(projectsRoot, name);
  await mkdir(folder);
  const response = await request.post('/api/sessions', { data: { path: folder } });
  expect(response.status()).toBe(201);
  createdIds.push(((await response.json()) as { id: string }).id);
  await page.goto('/');
  await entry(page, folder).getByTitle(folder, { exact: true }).click();
  await expect(terminal(page)).toContainText('READY');
  await page.locator('.xterm-screen').click();
  await page.keyboard.type('WORK');
  await page.keyboard.press('Enter');
  await expect(entry(page, folder)).toContainText('Running');
}

async function openSessionConfirmation(page: Page): Promise<Locator> {
  await chooseInSessionMenu(page, 'Terminate session');
  const dialog = sessionConfirmation(page);
  await expect(dialog).toBeVisible();
  await expect(page.locator('.modal-backdrop.is-leaving')).toHaveCount(0);
  await dialog.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  return dialog;
}

async function openProcessConfirmation(page: Page): Promise<Locator> {
  await page.goto('/');
  await expect(list(page)).toBeVisible();
  await settingsButton(page).click();
  await settingsPopup(page).getByRole('tab', { name: 'Processes', exact: true }).click();
  const own = processRows(page).filter({ hasText: 'This instance' });
  await expect(own).toHaveCount(1);
  await own.getByRole('button', { name: 'Terminate', exact: true }).click();
  const dialog = processConfirmation(page);
  await expect(dialog).toBeVisible();
  await dialog.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  return dialog;
}

// plan-popup_glass/REQ-12: at a narrow window the frame narrows and the text wraps inside it
test('in a narrow window nothing of "Terminate the Session?" crosses its border', async ({ page, request }) => {
  // The session opens at the default size: at 360 px the terminal is too narrow to show its READY line.
  await openWorkingSession(page, request, 'working-narrow');
  await page.setViewportSize({ width: 360, height: 640 });
  await page.waitForFunction(() => window.innerWidth === 360 && document.documentElement.clientWidth <= 360);
  const dialog = await openSessionConfirmation(page);

  expect(await crossings(dialog)).toEqual([]);
});

// plan-popup_glass/REQ-13, Dialog "Mount": the backdrop of the nested confirmation covers the whole window
test('the backdrop of "Terminate the Process?" covers the whole window', async ({ page }) => {
  const dialog = await openProcessConfirmation(page);
  const box = await dialog.locator('xpath=..').boundingBox();
  const viewport = page.viewportSize();

  expect(box).not.toBeNull();
  expect(Math.round(box!.x)).toBe(0);
  expect(Math.round(box!.y)).toBe(0);
  expect(Math.round(box!.width)).toBe(viewport!.width);
  expect(Math.round(box!.height)).toBe(viewport!.height);
});

// plan-popup_glass/REQ-13: at a narrow window the long text of the process confirmation wraps inside its border
test('in a narrow window nothing of "Terminate the Process?" crosses its border', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const dialog = await openProcessConfirmation(page);

  expect(await crossings(dialog)).toEqual([]);
});

// Dialog "Stacked dialogs": Esc closes only the confirmation, Settings stays open on "Processes"
test('Esc closes "Terminate the Process?" and leaves Settings open', async ({ page }) => {
  await openProcessConfirmation(page);

  await page.keyboard.press('Escape');

  await expect(processConfirmation(page)).toHaveCount(0);
  await expect(settingsPopup(page)).toBeVisible();
  await expect(settingsPopup(page).getByRole('tab', { name: 'Processes', exact: true })).toHaveAttribute('aria-selected', 'true');
});
