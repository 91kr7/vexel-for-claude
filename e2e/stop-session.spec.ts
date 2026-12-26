// e2e of plan-claude_sessions_client, batch stop-session.
import { mkdir, mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Page, type Request, expect, test } from '@playwright/test';
import { chooseInSessionMenu, moreActions, openSessionMenu, sessionMenu } from './session-menu';

let projectsRoot: string;
const createdIds: string[] = [];

test.beforeAll(async () => {
  projectsRoot = await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-stop-'));
});

test.afterEach(async ({ request }) => {
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
});

const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entry = (page: Page, folder: string) => list(page).getByRole('button').filter({ has: page.getByTitle(folder, { exact: true }) });
const terminal = (page: Page) => page.locator('.xterm-rows');
const terminate = (page: Page) => chooseInSessionMenu(page, 'Terminate session');
/** plan-unified_ui/REQ-51: the session stays open, as an ended one, with nothing left to terminate or interrupt. */
async function expectOpenAsEnded(page: Page, folder: string): Promise<void> {
  await expect(entry(page, folder)).toContainText('Ended');
  await expect(entry(page, folder)).toHaveAttribute('aria-current', 'true');
  await expect(page.getByRole('region', { name: `Terminal: ${path.basename(folder)}` })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Interrupt' })).toHaveCount(0);
  await openSessionMenu(page);
  await expect(sessionMenu(page).getByRole('button', { name: 'Rename session' })).toBeVisible();
  await expect(sessionMenu(page).getByRole('button', { name: 'Terminate session' })).toHaveCount(0);
}
const confirmation = (page: Page) =>
  page.getByRole('alertdialog').or(page.getByRole('dialog')).filter({ hasText: 'Terminate the Session?' });

async function newFolder(name: string): Promise<string> {
  const folder = path.join(projectsRoot, name);
  await mkdir(folder);
  return folder;
}

async function startViaApi(request: APIRequestContext, folder: string): Promise<string> {
  const response = await request.post('/api/sessions', { data: { path: folder } });
  expect(response.status()).toBe(201);
  const { id } = (await response.json()) as { id: string };
  createdIds.push(id);
  return id;
}

async function openSession(page: Page, request: APIRequestContext, name: string): Promise<{ id: string; folder: string }> {
  const folder = await newFolder(name);
  const id = await startViaApi(request, folder);
  await page.goto('/');
  await entry(page, folder).getByTitle(folder, { exact: true }).click();
  await expect(terminal(page)).toContainText('READY');
  return { id, folder };
}

async function typeLine(page: Page, text: string): Promise<void> {
  await page.locator('.xterm-screen').click();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
}

function recordStopRequests(page: Page, id: string): Request[] {
  const requests: Request[] = [];
  page.on('request', (r) => {
    if (new URL(r.url()).pathname === `/api/sessions/${id}/stop`) requests.push(r);
  });
  return requests;
}

async function lastTick(page: Page): Promise<number> {
  const text = (await terminal(page).textContent()) ?? '';
  return Math.max(0, ...[...text.matchAll(/TICK(\d+)/g)].map((m) => Number(m[1])));
}

// plan-claude_sessions_client/REQ-23
test('the user stops an idle session', async ({ page, request }) => {
  const { id, folder } = await openSession(page, request, 'idle');
  await expect(entry(page, folder)).toContainText('Idle');
  const stops = recordStopRequests(page, id);

  await terminate(page);

  await expect(confirmation(page)).toHaveCount(0);
  await expectOpenAsEnded(page, folder);
  expect(stops.map((r) => [r.method(), r.postData()])).toEqual([['POST', null]]);
});

// plan-claude_sessions_client/REQ-23
test('a session that needs input stops at once', async ({ page, request }) => {
  const { id, folder } = await openSession(page, request, 'needs-input');
  await typeLine(page, 'PERM');
  await expect(entry(page, folder)).toContainText('Needs Input');
  const stops = recordStopRequests(page, id);

  await terminate(page);

  await expect(confirmation(page)).toHaveCount(0);
  await expect(entry(page, folder)).toContainText('Ended');
  expect(stops).toHaveLength(1);
});

// plan-claude_sessions_client/REQ-24
test('stopping a working session asks for confirmation; "Cancel" keeps it working', async ({ page, request }) => {
  const { id, folder } = await openSession(page, request, 'working-cancel');
  await typeLine(page, 'WORK');
  await expect(entry(page, folder)).toContainText('Running');
  const stops = recordStopRequests(page, id);

  await terminate(page);

  await expect(confirmation(page)).toBeVisible();
  await expect(confirmation(page).getByRole('button', { name: 'Cancel' })).toBeFocused();
  await expect(confirmation(page).getByRole('button', { name: 'Terminate', exact: true })).toBeVisible();
  await page.waitForTimeout(500);
  expect(stops, 'no stop request before the confirmation').toHaveLength(0);

  await confirmation(page).getByRole('button', { name: 'Cancel' }).click();

  await expect(confirmation(page)).toHaveCount(0);
  const tick = await lastTick(page);
  await expect.poll(() => lastTick(page)).toBeGreaterThan(tick + 2);
  await expect(entry(page, folder)).toContainText('Running');
  expect(stops, 'no stop request after "Cancel"').toHaveLength(0);
  await expect(moreActions(page)).not.toHaveAttribute('aria-busy', 'true');
});

// plan-claude_sessions_client/REQ-23, REQ-24
test('confirming the stop of a working session ends it', async ({ page, request }) => {
  const { id, folder } = await openSession(page, request, 'working-confirm');
  await typeLine(page, 'WORK');
  await expect(entry(page, folder)).toContainText('Running');
  const stops = recordStopRequests(page, id);

  await terminate(page);
  await confirmation(page).getByRole('button', { name: 'Terminate', exact: true }).click();

  await expect(confirmation(page)).toHaveCount(0);
  await expectOpenAsEnded(page, folder);
  expect(stops.map((r) => [r.method(), r.postData()])).toEqual([['POST', null]]);
});

// plan-claude_sessions_client/REQ-24, StopSessionButton: an open confirmation closes when the session ends
test('the confirmation disappears when the session ends meanwhile', async ({ page, request }) => {
  const { id, folder } = await openSession(page, request, 'ends-while-confirming');
  await typeLine(page, 'WORK');
  await expect(entry(page, folder)).toContainText('Running');
  await terminate(page);
  await expect(confirmation(page)).toBeVisible();

  expect((await request.post(`/api/sessions/${id}/stop`)).status()).toBe(202);

  await expect(entry(page, folder)).toContainText('Ended');
  await expect(confirmation(page)).toHaveCount(0);
});

// plan-claude_sessions_client/REQ-23, plan-claude_sessions_client-ui_redesign/REQ-30: a failed stop only shows its error
test('a failed stop request shows its error and changes nothing else', async ({ page, request }) => {
  const { id, folder } = await openSession(page, request, 'failed-stop');
  const failed = page.waitForResponse((r) => new URL(r.url()).pathname === `/api/sessions/${id}/stop`);
  await page.route(`**/api/sessions/${id}/stop`, (route) => route.fulfill({ status: 500, body: '' }));
  const entryBefore = await entry(page, folder).innerText();

  await terminate(page);
  expect((await failed).status()).toBe(500);
  await page.waitForTimeout(800);

  await expect(confirmation(page)).toHaveCount(0);
  await expect(page.getByRole('alert')).toHaveText(['Could not terminate the session.']);
  await expect(moreActions(page)).not.toHaveAttribute('aria-busy', 'true');
  expect(await entry(page, folder).innerText()).toBe(entryBefore);
  await expect(terminal(page)).not.toContainText('[Session disconnected]');
});

// plan-claude_sessions_client/REQ-23, SessionView: a change of state does not reconnect the terminal
test('a state change of the open session keeps its terminal connection', async ({ page, request }) => {
  const folder = await newFolder('no-reconnect');
  const id = await startViaApi(request, folder);
  const attaches: string[] = [];
  page.on('websocket', (ws) => {
    if (ws.url().includes(`/api/sessions/${id}/attach`)) attaches.push(ws.url());
  });
  await page.goto('/');
  await entry(page, folder).getByTitle(folder, { exact: true }).click();
  await expect(terminal(page)).toContainText('READY');

  await typeLine(page, 'TURN');
  await expect(entry(page, folder)).toContainText('Running');
  await expect(terminal(page)).toContainText('TURN-DONE');
  await expect(entry(page, folder)).toContainText('Idle');

  expect(attaches).toHaveLength(1);
  await expect(terminal(page)).not.toContainText('[Session disconnected]');
});
