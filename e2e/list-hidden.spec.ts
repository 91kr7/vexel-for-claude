// e2e of plan-joined_list, batch joined-list: the list that the user hides and shows. The server runs the fake CLI (playwright.config.ts).
/// <reference lib="dom" />
import { mkdir, mkdtemp, realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, expect, test } from '@playwright/test';
import { clientKey } from './client-keys';
import { currentView, pageSettled, presses, recordPresses } from './motion';

// A route handler can still wait on the server when a test ends: its error then must not fail the test.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

let projectsRoot: string;
const createdIds: string[] = [];
const watchers: WebSocket[] = [];

// The page shows only the sessions of the running test.
test.beforeEach(async ({ page }) => {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-list-hidden-')));
  const own = (session: { folder?: unknown } | undefined) => typeof session?.folder === 'string' && session.folder.startsWith(projectsRoot + path.sep);
  await page.route(
    (url) => url.pathname === '/api/sessions',
    async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const response = await route.fetch();
      await route.fulfill({ response, json: ((await response.json()) as { folder?: unknown }[]).filter(own) });
    },
  );
  await page.routeWebSocket(/\/api\/sessions\/events$/, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((message) => {
      const frame = JSON.parse(String(message)) as { type?: string; session?: { folder?: unknown } };
      if (frame.type !== 'session' || own(frame.session)) ws.send(message);
    });
  });
});

test.afterEach(async ({ request }) => {
  for (const socket of watchers.splice(0)) socket.close();
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
});

test.use({ viewport: { width: 1440, height: 900 } });

const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const hideButton = (page: Page) => list(page).getByRole('button', { name: 'Hide the list', exact: true });
const railButton = (page: Page, name: string) => page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name, exact: true });
const entry = (page: Page, folder: string) => list(page).locator('.session-entry').filter({ has: page.getByTitle(folder, { exact: true }) });
const terminal = (page: Page) => currentView(page).locator('.xterm-rows');

async function startSession(request: APIRequestContext, name: string): Promise<{ id: string; folder: string }> {
  const folder = path.join(projectsRoot, name);
  await mkdir(folder);
  const response = await request.post('/api/sessions', { data: { path: folder } });
  expect(response.status()).toBe(201);
  const { id } = (await response.json()) as { id: string };
  createdIds.push(id);
  return { id, folder };
}

async function askPermission(request: APIRequestContext, id: string): Promise<void> {
  const response = await request.post(`/api/sessions/${id}/hook-events`, { data: { hook_event_name: 'PermissionRequest', tool_name: 'Bash' } });
  expect(response.status()).toBe(204);
}

async function openFromList(page: Page, folder: string): Promise<void> {
  await entry(page, folder).getByTitle(folder, { exact: true }).click();
  await expect(terminal(page)).toContainText('READY');
  await expect(terminal(page)).toContainText(`CWD:${folder}`);
  await pageSettled(page);
}

/** The last terminal width that the CLI reported, read by a client that sends no size. */
function reportedColumns(baseURL: string, id: string): () => number {
  const socket = new WebSocket(`${baseURL.replace('http', 'ws')}/api/sessions/${id}/attach`);
  watchers.push(socket);
  let text = '';
  socket.addEventListener('message', (event) => (text += String(event.data)));
  return () => Number([...text.matchAll(/(?:SIZE|WINCH):(\d+)x\d+/g)].at(-1)?.[1] ?? 0);
}

/** The columns of each `resize` that the page sends to the session; call it before the page loads. */
function sentColumns(page: Page, id: string): number[] {
  const sent: number[] = [];
  page.on('websocket', (socket) => {
    if (!socket.url().includes(`/api/sessions/${id}/attach`)) return;
    socket.on('framesent', ({ payload }) => {
      if (typeof payload !== 'string') return;
      const frame = JSON.parse(payload) as { type?: string; cols?: number };
      if (frame.type === 'resize') sent.push(frame.cols!);
    });
  });
  return sent;
}

/** The number of the first row on screen, of the rows that COUNT prints. */
const topRowNumber = (page: Page) =>
  terminal(page).evaluate((rows) => Number([...rows.children].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)[0]?.textContent?.trim().slice(1)));

/** Makes the slides long enough for a press to land in them. */
const slowSlides = (page: Page) =>
  page.evaluate(() => {
    for (const name of ['--motion-duration-enter', '--motion-duration-exit']) document.documentElement.style.setProperty(name, '1500ms');
  });

async function box(target: Locator) {
  const b = await target.boundingBox();
  expect(b, 'element is rendered').not.toBeNull();
  return b!;
}

/** Whether the focused element draws the focus ring colour as an outline or a box-shadow. */
const focusShowsRing = (page: Page) =>
  page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.color = 'var(--color-focus-ring)';
    document.body.append(probe);
    const ring = getComputedStyle(probe).color;
    probe.remove();
    const s = getComputedStyle(document.activeElement!);
    return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 && s.outlineColor === ring) || s.boxShadow.includes(ring);
  });

async function expectFocusWithRing(page: Page, target: Locator): Promise<void> {
  await expect(target).toBeFocused();
  await expect.poll(() => focusShowsRing(page), 'the focus is visible').toBe(true);
}

// plan-joined_list/REQ-6, REQ-8, REQ-9, REQ-12 — scenario "The user hides the list and gets more room for the terminal"; AppLayout spec, "the slide of the list"
test('"Hide the list" gives its room to the open session, which keeps its scroll, its side panel and its terminal, with one resize per slide, and a new request does not show the list', async ({
  page,
  request,
  baseURL,
}) => {
  const open = await startSession(request, 'stays-open');
  const other = await startSession(request, 'asks-later');
  const sent = sentColumns(page, open.id);
  await page.goto('/');
  await openFromList(page, open.folder);
  const main = page.getByRole('main');
  const sidePanel = currentView(page).getByRole('region', { name: 'Subagents', exact: true });
  await currentView(page).getByRole('button', { name: 'Subagents', exact: true }).click();
  await expect(sidePanel).toBeVisible();
  await currentView(page).locator('.xterm').evaluate((el) => el.setAttribute('data-same-terminal', ''));
  const sameTerminal = currentView(page).locator('.xterm[data-same-terminal]');
  const columns = reportedColumns(baseURL!, open.id);
  await currentView(page).locator('.xterm-screen').click();
  await page.keyboard.type('COUNT');
  await page.keyboard.press('Enter');
  await expect(terminal(page)).toContainText('COUNT-DONE');
  await expect(async () => {
    for (let step = 0; step < 5; step++) await page.mouse.wheel(0, -500);
    expect(await topRowNumber(page)).toBeLessThan(250);
  }, 'the terminal is scrolled up').toPass({ intervals: [50] });
  await page.waitForTimeout(500);
  const row = await topRowNumber(page);
  await expect.poll(columns, 'the CLI reported its size').toBeGreaterThan(0);
  const narrowColumns = columns();
  const listBox = await box(list(page));
  const mainBox = await box(main);

  sent.splice(0);
  await hideButton(page).click();
  await expect(list(page)).toBeHidden();
  await pageSettled(page);
  await expect(page.getByRole('separator', { name: 'Resize Session List' })).toBeHidden();
  await expect(railButton(page, 'Sessions')).not.toHaveAttribute('aria-current');
  const wide = await box(main);
  expect(wide.x, 'the session starts where the list was').toBeLessThan(listBox.x + listBox.width / 2);
  expect(wide.x + wide.width, 'the right side does not move').toBeCloseTo(mainBox.x + mainBox.width, 0);
  await expect.poll(columns, 'the CLI gets more columns').toBeGreaterThan(narrowColumns);
  expect(sent, 'one resize for the slide that hides').toEqual([columns()]);
  await expect(sameTerminal).toBeVisible();
  await expect(sidePanel).toBeVisible();
  // The long rows above wrap again at the new width: the text can move by a few rows.
  await expect.poll(async () => Math.abs((await topRowNumber(page)) - row), 'the terminal keeps its scroll position').toBeLessThan(10);

  await askPermission(request, other.id);
  await expect(page.getByRole('status').filter({ hasText: 'needs your input' })).toBeVisible();
  await expect(railButton(page, 'Sessions')).toHaveText(/1/);
  await expect(list(page)).toBeHidden();

  sent.splice(0);
  await railButton(page, 'Sessions').click();
  await expect(list(page)).toBeVisible();
  await expect(railButton(page, 'Sessions')).toHaveAttribute('aria-current', 'page');
  await pageSettled(page);
  await expect.poll(columns, 'the CLI gets its first size again').toBe(narrowColumns);
  expect(sent, 'one resize for the slide that shows').toEqual([narrowColumns]);
  await expect(sameTerminal).toBeVisible();
  await expect(sidePanel).toBeVisible();
  await expect.poll(() => topRowNumber(page), 'the terminal keeps its scroll position').toBe(row);
});

// AppLayout spec, "a press during a slide"
test('fast presses on "Sessions" during a slide end in the state of the last press, and the list then takes input', async ({ page, request }) => {
  const { folder } = await startSession(request, 'fast-presses');
  await page.goto('/');
  await expect(entry(page, folder)).toBeVisible();
  await pageSettled(page);
  await slowSlides(page);
  await recordPresses(page, '.list-panel');
  const pressThreeTimes = async () => {
    for (let press = 0; press < 3; press++) await railButton(page, 'Sessions').click();
    expect((await presses(page)).slice(-2).map(({ during }) => during), 'the last two presses land during a slide').toEqual([true, true]);
    await pageSettled(page);
  };

  await pressThreeTimes();
  await expect(list(page), 'hide, show, hide').toBeHidden();
  await expect(railButton(page, 'Sessions')).not.toHaveAttribute('aria-current');

  await pressThreeTimes();
  await expect(list(page), 'show, hide, show').toBeVisible();
  await expect(railButton(page, 'Sessions')).toHaveAttribute('aria-current', 'page');
  await entry(page, folder).getByTitle(folder, { exact: true }).click();
  await expect(terminal(page)).toContainText(`CWD:${folder}`);
  await expect(list(page)).toBeVisible();
});

// AppLayout spec, "no slide"
test('with reduced motion the list goes and comes at once, with no slide', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(hideButton(page)).toBeVisible();
  const oneFrameAfterPress = (button: Locator) =>
    button.evaluate(async (element: HTMLElement) => {
      element.click();
      await new Promise(requestAnimationFrame);
      const panel = document.querySelector<HTMLElement>('[aria-label="Session List"]');
      return { shown: (panel?.offsetWidth ?? 0) > 0, slides: (panel?.getAnimations() ?? []).some(({ playState }) => playState === 'running') };
    });
  expect(await oneFrameAfterPress(hideButton(page))).toEqual({ shown: false, slides: false });
  expect(await oneFrameAfterPress(railButton(page, 'Sessions'))).toEqual({ shown: true, slides: false });
});

// plan-joined_list/REQ-13, REQ-8 — scenario "The list stays hidden after a reload"
test('after a reload a hidden list shows in no frame, and the main area has its room with no open session', async ({ page }) => {
  await page.addInitScript(() => {
    const seen: boolean[] = [];
    (window as unknown as { listSeen: boolean[] }).listSeen = seen;
    const record = () => {
      if (document.querySelector('nav')) seen.push((document.querySelector<HTMLElement>('[aria-label="Session List"]')?.offsetWidth ?? 0) > 0);
    };
    new MutationObserver(record).observe(document, { childList: true, subtree: true });
    const frame = () => {
      record();
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
  const listSeen = () => page.evaluate(() => (window as unknown as { listSeen: boolean[] }).listSeen);
  await page.goto('/');
  const listBox = await box(list(page));
  await hideButton(page).click();
  await expect(list(page)).toBeHidden();

  const loaded = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/sessions');
  await page.reload();
  await loaded;
  await expect(page.getByText('No open session.')).toBeVisible();
  await expect.poll(async () => (await listSeen()).length, 'the page was watched for many frames').toBeGreaterThan(30);
  expect(await listSeen()).not.toContain(true);
  expect((await box(page.getByRole('main'))).x).toBeLessThan(listBox.x + listBox.width / 2);
});

// plan-joined_list/REQ-14, REQ-10, REQ-11 — scenario "The user works from the keyboard with the list hidden"
test('from the keyboard, hiding moves the focus to "Sessions", and "Sessions" and "Focus the list" show the list with the focus on a row', async ({ page, request }) => {
  const { folder } = await startSession(request, 'keyboard');
  await page.goto('/');
  await expect(entry(page, folder)).toBeVisible();
  await railButton(page, 'Settings').focus();
  await page.keyboard.press('Tab');
  await expectFocusWithRing(page, hideButton(page));

  await page.keyboard.press('Enter');
  await expect(list(page)).toBeHidden();
  await expectFocusWithRing(page, railButton(page, 'Sessions'));

  await page.keyboard.press('Space');
  await expectFocusWithRing(page, entry(page, folder));

  await hideButton(page).click();
  await expect(list(page)).toBeHidden();
  await page.keyboard.press(clientKey('Alt+KeyL'));
  await expectFocusWithRing(page, entry(page, folder));
});

// plan-joined_list/REQ-11 — scenario "The user renames the open session with the list hidden"
test('with the list hidden, Alt+E renames the open session in a window and the list stays hidden', async ({ page, request }) => {
  const { folder } = await startSession(request, 'rename-hidden');
  await page.goto('/');
  await openFromList(page, folder);
  await hideButton(page).click();
  await expect(list(page)).toBeHidden();

  await page.keyboard.press(clientKey('Alt+KeyE'));
  const field = page.getByRole('dialog', { name: 'Rename session' }).getByRole('textbox', { name: 'Session Name' });
  await expect(field).toBeFocused();
  await field.fill('Renamed while hidden');
  await page.keyboard.press('Enter');
  await expect(field).toHaveCount(0);
  await expect(currentView(page).locator('.session-header')).toContainText('Renamed while hidden');
  await expect(list(page)).toBeHidden();
});

// plan-joined_list/REQ-11, REQ-12
test('with the list hidden, Alt+1 to Alt+3 open the sessions in the order of the list, which stays hidden', async ({ page, request }) => {
  const sessions = [await startSession(request, 'order-a'), await startSession(request, 'order-b'), await startSession(request, 'order-c')];
  await askPermission(request, sessions[1]!.id);
  await page.goto('/');
  await expect(list(page).locator('.session-entry')).toHaveCount(3);
  await expect(list(page).locator('.session-entry').first()).toContainText('order-b');
  const shown = await list(page).locator('.session-entry').allInnerTexts();
  const order = shown.map((text) => sessions.find(({ folder }) => text.includes(path.basename(folder)))!.folder);
  await hideButton(page).click();
  await expect(list(page)).toBeHidden();

  for (const [index, folder] of order.entries()) {
    await page.keyboard.press(clientKey(`Alt+Digit${index + 1}`));
    await expect(terminal(page)).toContainText(`CWD:${folder}`);
  }
  await expect(list(page)).toBeHidden();
});
