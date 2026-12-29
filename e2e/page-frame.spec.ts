// e2e of plan-claude_sessions_client-ui_redesign-material3_mock, batch page-frame, brought to the Studio frame of plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark.
// The server runs the fake CLI (playwright.config.ts).
/// <reference lib="dom" />
import { mkdir, mkdtemp, realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, type WebSocketRoute, expect, test } from '@playwright/test';
import { clientKey } from './client-keys';
import { paintedContrastOf, READABLE } from './contrast';
import { currentView, settled } from './motion';

// A route handler can still wait on the server when a test ends: its error then must not fail the test.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

type Box = { x: number; y: number; width: number; height: number };

let projectsRoot: string;
const createdIds: string[] = [];

// A root per test: ended sessions stay in the list, so each test sees only its own.
test.beforeEach(async () => {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-frame-')));
});

test.afterEach(async ({ request }) => {
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
});

const topBar = (page: Page) => page.getByRole('banner');
const rail = (page: Page) => page.getByRole('navigation', { name: 'Main Navigation' });
const railButton = (page: Page, name: string) => rail(page).getByRole('button', { name, exact: true });
const panel = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entries = (page: Page) => panel(page).locator('.session-entry');
const entry = (page: Page, folder: string) => entries(page).filter({ has: page.getByTitle(folder, { exact: true }) });
const chip = (page: Page) => panel(page).getByRole('status').filter({ hasText: /needs? input/ });
const badge = (page: Page) => railButton(page, 'Sessions').locator('.nav-rail-badge');
const snackbar = (page: Page) => page.getByRole('status').filter({ hasText: 'needs your input' });
const terminal = (page: Page) => currentView(page).locator('.xterm-rows');
const chooser = (page: Page) => page.getByRole('dialog', { name: 'New Claude Code Session' });
const history = (page: Page) => page.getByRole('dialog', { name: 'Resume Session' });

/** Shows in the page only the sessions of this test: other tests start sessions on the same server at the same time. */
async function showOnlyOwnSessions(page: Page): Promise<() => WebSocketRoute> {
  let events: WebSocketRoute | undefined;
  const own = (session: { folder?: unknown } | undefined) => typeof session?.folder === 'string' && session.folder.startsWith(projectsRoot + path.sep);
  await page.route(
    (url) => url.pathname === '/api/sessions',
    async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const response = await route.fetch();
      const sessions = (await response.json()) as { folder?: unknown }[];
      await route.fulfill({ response, json: sessions.filter(own) });
    },
  );
  await page.routeWebSocket(/\/api\/sessions\/events$/, (ws) => {
    events = ws;
    const server = ws.connectToServer();
    server.onMessage((message) => {
      const frame = JSON.parse(String(message)) as { type?: string; session?: { folder?: unknown } };
      if (frame.type !== 'session' || own(frame.session)) ws.send(message);
    });
  });
  return () => events!;
}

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

async function postHook(request: APIRequestContext, id: string, event: Record<string, string>): Promise<void> {
  const response = await request.post(`/api/sessions/${id}/hook-events`, { data: event });
  expect(response.status()).toBe(204);
}

const askPermission = (request: APIRequestContext, id: string) => postHook(request, id, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
const finishTurn = (request: APIRequestContext, id: string) => postHook(request, id, { hook_event_name: 'Stop' });

async function openFromList(page: Page, folder: string): Promise<void> {
  await entry(page, folder).getByTitle(folder, { exact: true }).click();
  await expect(terminal(page)).toContainText(`CWD:${folder}`);
}

async function box(locator: Locator): Promise<Box> {
  const b = await locator.boundingBox();
  expect(b, 'element is rendered').not.toBeNull();
  return b!;
}

async function computedColour(page: Page, cssValue: string): Promise<string> {
  return page.evaluate((value) => {
    const probe = document.createElement('div');
    probe.style.color = value;
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, cssValue);
}

/** Whether the focused element draws the focus ring colour as an outline or a box-shadow. */
async function focusedShowsRing(page: Page): Promise<boolean> {
  const ring = await computedColour(page, 'var(--color-focus-ring)');
  return page.evaluate((ringColour) => {
    const el = document.activeElement;
    if (!el) return false;
    const s = getComputedStyle(el);
    const outline = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0 && s.outlineColor === ringColour;
    return outline || s.boxShadow.includes(ringColour);
  }, ring);
}

test.describe('rail and list panel', () => {
  // plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-14, REQ-17: scenario "The user starts a new session from the rail"
  test('at 1440 px the top bar shows the brand, the rail its actions and no logo, the panel "Sessions", and "New Claude Code Session" opens the dialog', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');

    await expect(page).toHaveTitle('Vexel for Claude');
    await expect(rail(page).getByRole('img')).toHaveCount(0);
    for (const name of ['New Claude Code Session', 'Sessions', 'Resume']) await expect(railButton(page, name)).toBeVisible();
    await expect(topBar(page).getByText('Vexel', { exact: true })).toBeVisible();
    await expect(topBar(page).getByText('for Claude', { exact: true })).toBeVisible();
    await expect(panel(page).getByText('Vexel', { exact: true })).toHaveCount(0);
    await expect(panel(page).getByRole('heading', { level: 1, name: 'Sessions', exact: true })).toBeVisible();

    await railButton(page, 'New Claude Code Session').click();
    await expect(chooser(page)).toBeVisible();
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock/REQ-8: scenario "The user opens the resume history from the rail"
  test('"Resume" in the rail opens the resume history', async ({ page }) => {
    await page.goto('/');
    await railButton(page, 'Resume').click();
    await expect(history(page)).toBeVisible();
  });

  // NavigationRail "Shows": "Sessions" is always the current page, "Resume" never
  test('"Sessions" carries aria-current="page" and "Resume" does not', async ({ page }) => {
    await page.goto('/');
    await expect(railButton(page, 'Sessions')).toHaveAttribute('aria-current', 'page');
    await expect(railButton(page, 'Resume')).not.toHaveAttribute('aria-current');
    await railButton(page, 'Resume').click();
    await expect(history(page)).toBeVisible();
    await history(page).getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(railButton(page, 'Sessions')).toHaveAttribute('aria-current', 'page');
  });

  // AppLayout rule: the list panel has no "New Session" or "Resume Session" button
  test('the list panel holds no "New Session" or "Resume Session" button and there is no complementary sidebar', async ({ page }) => {
    await showOnlyOwnSessions(page);
    await page.goto('/');
    await expect(panel(page)).toBeVisible();
    for (const name of ['New Session', 'Resume Session', 'Resume']) await expect(panel(page).getByRole('button', { name, exact: true })).toHaveCount(0);
    await expect(page.getByRole('complementary')).toHaveCount(0);
  });
});

// plan-unified_ui/REQ-8, REQ-10, REQ-11 — scenario "The user moves between the lists with a session open"
test('"Projects" and "Sessions" change the list only, and the open session stays beside it', async ({ page, request }) => {
  await showOnlyOwnSessions(page);
  const folder = await newFolder('stays-open');
  await startViaApi(request, folder);
  await page.goto('/');
  await openFromList(page, folder);
  await currentView(page).locator('.xterm').evaluate((el) => el.setAttribute('data-same-terminal', ''));
  const title = panel(page).getByRole('heading', { level: 1 });
  for (const name of ['Projects', 'Sessions']) {
    await railButton(page, name).click();
    await expect(title).toHaveText(name);
    await expect(currentView(page).locator('.xterm[data-same-terminal]')).toBeVisible();
    await expect(terminal(page)).toContainText(`CWD:${folder}`);
  }
});

test.describe('needs-input badge and chip', () => {
  // plan-claude_sessions_client-ui_redesign-material3_mock/REQ-9, REQ-11: both follow the number of sessions that need input and hide at zero
  test('the rail badge and the panel chip show the number of sessions that need input and hide at zero', async ({ page, request }) => {
    await showOnlyOwnSessions(page);
    const first = await startViaApi(request, await newFolder('count-one'));
    const second = await startViaApi(request, await newFolder('count-two'));
    await page.goto('/');
    await expect(entries(page)).toHaveCount(2);

    await expect(chip(page)).toHaveCount(0);
    await expect(badge(page)).toHaveCount(0);
    await expect(railButton(page, 'Sessions')).toHaveText('Sessions');
    await expect(panel(page).getByRole('status')).toHaveCount(1);

    await askPermission(request, first);
    await expect(chip(page)).toHaveText('1 needs input');
    await expect(badge(page)).toHaveText('1');
    await askPermission(request, second);
    await expect(chip(page)).toHaveText('2 need input');
    await expect(badge(page)).toHaveText('2');
    await expect(railButton(page, 'Sessions'), 'the badge does not change the accessible name').toHaveCount(1);

    await finishTurn(request, first);
    await expect(chip(page)).toHaveText('1 needs input');
    await expect(badge(page)).toHaveText('1');
    await finishTurn(request, second);
    await expect(chip(page)).toHaveCount(0);
    await expect(badge(page)).toHaveCount(0);
    await expect(railButton(page, 'Sessions')).toHaveText('Sessions');
  });
});

test.describe('rail "Sessions" moves the focus to the list', () => {
  // plan-joined_list/REQ-7, REQ-10; AppLayout "Actions": the open session's entry gets the focus
  test('with a session open, a press of "Sessions" hides the list, and the next one shows it and focuses the entry of that session with the focus ring', async ({ page, request }) => {
    await showOnlyOwnSessions(page);
    const other = await newFolder('focus-other');
    const opened = await newFolder('focus-open');
    await startViaApi(request, other);
    await startViaApi(request, opened);
    await page.goto('/');
    await openFromList(page, opened);

    await railButton(page, 'Sessions').click();
    await expect(panel(page)).toBeHidden();
    await railButton(page, 'Sessions').click();
    await expect(entry(page, opened)).toBeFocused();
    await expect.poll(() => focusedShowsRing(page), 'the focused entry shows the focus ring').toBe(true);
  });

  // AppLayout "Actions": no open session, the first enabled entry gets the focus
  test('with no session open, "Sessions" pressed in the "Projects" view focuses the first entry of the list', async ({ page, request }) => {
    await showOnlyOwnSessions(page);
    await startViaApi(request, await newFolder('first-a'));
    await startViaApi(request, await newFolder('first-b'));
    await page.goto('/');
    await expect(entries(page)).toHaveCount(2);

    await railButton(page, 'Projects').click();
    await railButton(page, 'Sessions').click();
    await expect(entries(page).first()).toBeFocused();
  });

  // AppLayout "Actions": Ctrl+Shift+L follows the same rule, the first entry when the open session has none
  test('Ctrl+Shift+L with no entry for the open session focuses the first entry of the list', async ({ page, request }) => {
    await showOnlyOwnSessions(page);
    const unlisted = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-frame-unlisted-')));
    await startViaApi(request, await newFolder('still-listed'));
    await page.goto('/');
    await expect(entries(page)).toHaveCount(1);
    await railButton(page, 'New Claude Code Session').click();
    await page.getByRole('textbox', { name: 'Working Directory Path', exact: true }).fill(unlisted);
    const started = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/sessions' && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Start Session' }).click();
    createdIds.push(((await (await started).json()) as { id: string }).id);
    // Under the load of the complete run the terminal can take more than the default 5 s to attach.
    await expect(terminal(page)).toContainText(`CWD:${unlisted}`, { timeout: 15_000 });
    await expect(entries(page)).toHaveCount(1);
    await currentView(page).locator('.xterm-screen').click();

    await page.keyboard.press(clientKey('Control+Shift+L'));

    await expect(entries(page).first()).toBeFocused();
  });

  // AppLayout "Actions": with no list entry the focus goes to "New Claude Code Session" in the rail
  test('with an empty list, "Sessions" pressed in the "Projects" view focuses "New Claude Code Session" in the rail', async ({ page }) => {
    await showOnlyOwnSessions(page);
    await page.goto('/');
    await expect(panel(page).getByText('No sessions.')).toBeVisible();

    await railButton(page, 'Projects').click();
    await railButton(page, 'Sessions').click();
    await expect(railButton(page, 'New Claude Code Session')).toBeFocused();
  });
});

test.describe('needs-input snackbar', () => {
  // plan-needs_input_signal/REQ-17, REQ-18, REQ-19, REQ-27: scenario "The user answers a waiting session from the notice, with the list hidden"
  test('with the list hidden, the snackbar of a question opens its session with "Reply", and the list stays hidden', async ({ page, request }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await showOnlyOwnSessions(page);
    const billing = await newFolder('billing-api');
    const dashboard = await newFolder('web-dashboard');
    await startViaApi(request, billing);
    const dashboardId = await startViaApi(request, dashboard);
    await page.goto('/');
    await openFromList(page, billing);
    await railButton(page, 'Sessions').click();
    await expect(panel(page)).toBeHidden();
    await expect(snackbar(page)).toHaveCount(0);
    await page.evaluate(() => document.querySelectorAll('[role="status"]').forEach((region) => region.setAttribute('data-before-request', '')));

    await postHook(request, dashboardId, { hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion' });
    await expect(snackbar(page)).toHaveText(/^\s*web-dashboard needs your input\s*Claude has a question\s*Reply\s*$/);
    await expect(snackbar(page), 'the announcing element was there before').toHaveAttribute('data-before-request', '');
    await expect(badge(page)).toHaveText('1');

    await snackbar(page).getByRole('button', { name: 'Reply', exact: true }).click();
    await expect(terminal(page)).toContainText(`CWD:${dashboard}`);
    await expect(snackbar(page)).toHaveCount(0);
    await expect(panel(page)).toBeHidden();
  });

  // plan-needs_input_signal/REQ-25, REQ-26: scenarios "The notice waits for the user", "The user works with the keyboard and a screen reader"
  test('the snackbar leaves the focus and the keys to the terminal, and its button works with the keyboard and shows the focus', async ({ page, request }) => {
    await showOnlyOwnSessions(page);
    const open = await newFolder('typing-here');
    const waiting = await newFolder('asks-meanwhile');
    await startViaApi(request, open);
    const waitingId = await startViaApi(request, waiting);
    await page.goto('/');
    await openFromList(page, open);
    await currentView(page).locator('.xterm-screen').click();
    await page.keyboard.type('before ');

    await askPermission(request, waitingId);
    await expect(snackbar(page)).toBeVisible();
    await page.keyboard.type('and after');
    await page.keyboard.press('Enter');
    await expect(terminal(page)).toContainText('LINE:before and after');
    await expect(snackbar(page)).toBeVisible();

    const reply = snackbar(page).getByRole('button', { name: 'Reply', exact: true });
    await reply.focus();
    await page.keyboard.press('Shift+Tab');
    await expect(reply).not.toBeFocused();
    await page.keyboard.press('Tab');
    await expect(reply).toBeFocused();
    await expect.poll(() => focusedShowsRing(page), 'the focus is visible').toBe(true);
    await page.keyboard.press('Enter');
    await expect(terminal(page)).toContainText(`CWD:${waiting}`);
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-42; AppLayout "Shows": above the content
  test('the snackbar sits inside the window, above the open session', async ({ page, request }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await showOnlyOwnSessions(page);
    const open = await newFolder('place-open');
    const waiting = await newFolder('place-waiting');
    await startViaApi(request, open);
    const waitingId = await startViaApi(request, waiting);
    await page.goto('/');
    await openFromList(page, open);
    await askPermission(request, waitingId);
    await expect(snackbar(page)).toBeVisible();
    await settled(snackbar(page), true);

    const bar = await box(snackbar(page));
    expect(bar.x + bar.width).toBeLessThanOrEqual(1440);
    expect(bar.y + bar.height).toBeLessThanOrEqual(900);
    const onTop = await snackbar(page).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.left + 8, r.top + r.height / 2));
    });
    expect(onTop, 'nothing covers the snackbar').toBe(true);
  });

  // plan-needs_input_signal/REQ-24: scenario "The notice is easy to read over a busy terminal"
  test('the text of the snackbar is readable over a terminal full of text, in the three themes and in both window looks', async ({ page, request }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await showOnlyOwnSessions(page);
    const busy = await newFolder('busy-terminal');
    await startViaApi(request, busy);
    const waitingId = await startViaApi(request, await newFolder('asks-over-text'));
    await page.goto('/');
    await openFromList(page, busy);
    await currentView(page).locator('.xterm-screen').click();
    await page.keyboard.insertText('MW@#&%'.repeat(1500));
    await page.keyboard.press('Enter');
    await expect(terminal(page)).toContainText('MW@#&%');

    const unreadable: string[] = [];
    for (const theme of ['light', 'dark', 'dark-blue']) {
      for (const look of ['vexel', 'windows11']) {
        await page.evaluate((choice) => {
          localStorage.setItem('ai-client.theme', choice.theme);
          localStorage.setItem('ai-client.look', choice.look);
        }, { theme, look });
        await page.reload();
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await expect(page.locator('html')).toHaveAttribute('data-look', look);
        await entry(page, busy).getByTitle(busy, { exact: true }).click();
        await expect(terminal(page)).toContainText('MW@#&%');
        await currentView(page).locator('.xterm-screen').hover();
        await page.mouse.wheel(0, -200);
        const emptyRows = () => terminal(page).evaluate((rows) => [...rows.children].filter((row) => (row.textContent ?? '').trim().length < 60).length);
        await expect.poll(emptyRows, 'the terminal is full of text, its last rows included').toBe(0);
        await askPermission(request, waitingId);
        await expect(snackbar(page)).toBeVisible();
        for (const text of ['asks-over-text needs your input', 'Permission for Bash']) {
          const contrast = await paintedContrastOf(snackbar(page).getByText(text));
          if (contrast < READABLE) unreadable.push(`"${text}" in ${theme}, ${look}: ${contrast.toFixed(2)}`);
        }
      }
    }
    expect(unreadable, 'text under 4.5:1').toEqual([]);
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock/REQ-15, plan-needs_input_signal/REQ-19
  test('the snackbar shows beside the project list, and disappears when that session no longer needs input', async ({ page, request }) => {
    await showOnlyOwnSessions(page);
    const waitingId = await startViaApi(request, await newFolder('stops-asking'));
    await page.goto('/');
    await expect(entries(page)).toHaveCount(1);
    await railButton(page, 'Projects').click();
    await expect(entries(page)).toHaveCount(0);
    await askPermission(request, waitingId);
    await expect(snackbar(page)).toHaveText(/stops-asking needs your input/);

    await finishTurn(request, waitingId);
    await expect(snackbar(page)).toHaveCount(0);
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock/REQ-15: the snackbar hides when the user opens that session from the list
  test('the snackbar disappears when the user opens that session from the list', async ({ page, request }) => {
    await showOnlyOwnSessions(page);
    const folder = await newFolder('opened-from-list');
    const waitingId = await startViaApi(request, folder);
    await page.goto('/');
    await expect(entries(page)).toHaveCount(1);
    await askPermission(request, waitingId);
    await expect(snackbar(page)).toBeVisible();

    await openFromList(page, folder);
    await expect(snackbar(page)).toHaveCount(0);
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock/REQ-13: only a session that is not open gives the snackbar
  test('the open session that starts to need input gives no snackbar', async ({ page, request }) => {
    await showOnlyOwnSessions(page);
    const folder = await newFolder('open-asks');
    const id = await startViaApi(request, folder);
    await page.goto('/');
    await openFromList(page, folder);

    await askPermission(request, id);
    await expect(chip(page)).toHaveText('1 needs input');
    await expect(entry(page, folder)).toContainText('Needs Input');
    await expect(snackbar(page)).toHaveCount(0);
  });

  // NeedsInputSnackbar contract: sessions that already need input at the first list load give no snackbar
  test('a session that already needs input when the page loads gives no snackbar until it asks again', async ({ page, request }) => {
    await showOnlyOwnSessions(page);
    const id = await startViaApi(request, await newFolder('asked-before-load'));
    await askPermission(request, id);
    await page.goto('/');
    await expect(chip(page)).toHaveText('1 needs input');
    await expect(snackbar(page)).toHaveCount(0);

    await finishTurn(request, id);
    await expect(chip(page)).toHaveCount(0);
    await askPermission(request, id);
    await expect(snackbar(page)).toHaveText(/asked-before-load needs your input/);
  });

  // plan-needs_input_signal/REQ-21, REQ-22: scenario "Two sessions wait"
  test('the snackbar of a second session replaces the first one, which comes back once the second session is open', async ({ page, request }) => {
    await showOnlyOwnSessions(page);
    const firstId = await startViaApi(request, await newFolder('asks-first'));
    const second = await newFolder('asks-second');
    const secondId = await startViaApi(request, second);
    await page.goto('/');
    await expect(entries(page)).toHaveCount(2);

    await askPermission(request, firstId);
    await expect(snackbar(page)).toHaveText(/asks-first needs your input/);
    await askPermission(request, secondId);
    await expect(snackbar(page)).toHaveText(/asks-second needs your input/);
    await expect(snackbar(page)).toHaveCount(1);
    await expect(chip(page)).toHaveText('2 need input');

    await snackbar(page).getByRole('button', { name: 'Reply', exact: true }).click();
    await expect(terminal(page)).toContainText(`CWD:${second}`);
    await expect(snackbar(page)).toHaveText(/asks-first needs your input/);
  });
});
