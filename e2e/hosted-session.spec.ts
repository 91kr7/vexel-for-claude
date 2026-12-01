// e2e of plan-claude_sessions_client-ui_redesign-material3_mock, batch hosted-session, brought to the Studio subbar and terminal panel
// of plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark, and to the footer of plan-session_list_width.
import { mkdir, mkdtemp, realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, expect, test } from '@playwright/test';
import { clientKey } from './client-keys';
import { currentView, settled } from './motion';

// A route handler can still wait on the server when a test ends: its error then must not fail the test.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

type Box = { x: number; y: number; width: number; height: number };

// Rounding of fractional layout sizes.
const TOLERANCE = 1;
const LABEL = "aggiungi la validazione dell'IBAN al form di pagamento";

let projectsRoot: string;
const createdIds: string[] = [];

test.beforeAll(async () => {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-hosted-')));
});

test.afterEach(async ({ request }) => {
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
});

const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entry = (page: Page, folder: string) => list(page).getByRole('button').filter({ has: page.getByTitle(folder, { exact: true }) });
const mainArea = (page: Page) => page.getByRole('main');
const header = (page: Page) => mainArea(page).locator('header');
const panel = (page: Page) => mainArea(page).getByRole('region', { name: /^Terminal/ });
const footer = (page: Page) => currentView(page).locator('footer');
const zoomControls = (page: Page) => page.getByRole('group', { name: 'Terminal text size' });
const statePill = (page: Page, name: string) => header(page).getByText(name, { exact: true });
const snackbar = (page: Page) => page.getByRole('status').filter({ hasText: 'needs your input' });
const terminal = (page: Page) => page.locator('.xterm-rows');
const terminalInput = (page: Page) => page.locator('.xterm-helper-textarea');
const button = (page: Page, name: string) => header(page).getByRole('button', { name, exact: true });

/** Shows in the page only the sessions of this file: other tests start sessions on the same server at the same time. */
async function showOnlyOwnSessions(page: Page): Promise<void> {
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
    const server = ws.connectToServer();
    server.onMessage((message) => {
      const frame = JSON.parse(String(message)) as { type?: string; session?: { folder?: unknown } };
      if (frame.type !== 'session' || own(frame.session)) ws.send(message);
    });
  });
}

/** A new folder `<name>` in its own directory, so that tests can reuse the board folder names. */
async function newFolder(name: string): Promise<string> {
  const folder = path.join(await mkdtemp(path.join(projectsRoot, 't-')), name);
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

/** The board sample session: "billing-api", idle, with its label. */
async function startBillingApi(request: APIRequestContext): Promise<string> {
  const folder = await newFolder('billing-api');
  const id = await startViaApi(request, folder);
  await postHook(request, id, { hook_event_name: 'UserPromptSubmit', prompt: LABEL });
  await postHook(request, id, { hook_event_name: 'Stop' });
  return folder;
}

async function openFromList(page: Page, folder: string): Promise<void> {
  await entry(page, folder).getByTitle(folder, { exact: true }).click();
  await expect(terminal(page)).toContainText(`CWD:${folder}`);
}

async function box(locator: Locator): Promise<Box> {
  const b = await locator.boundingBox();
  expect(b, 'element is rendered').not.toBeNull();
  return b!;
}

const style = (target: Locator, property: string) => target.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), property);

async function styles(target: Locator, properties: string[]): Promise<Record<string, string>> {
  return target.evaluate((el, list) => {
    const s = getComputedStyle(el);
    return Object.fromEntries(list.map((p) => [p, s.getPropertyValue(p)]));
  }, properties);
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

const near = (actual: number, expected: number, what: string) => expect(Math.abs(actual - expected), `${what}: ${actual} vs ${expected}`).toBeLessThanOrEqual(TOLERANCE);

/** Whether the element draws the focus ring colour as an outline or a box-shadow. */
/** The focus ring of the terminal frame: a box-shadow ring of `--role-accent` at 22 % (plan-dark_blue_theme/REQ-27). */
async function showsRing(page: Page, target: Locator): Promise<boolean> {
  const ring = await computedColour(page, 'color-mix(in srgb, var(--role-accent) 22%, transparent)');
  return target.evaluate((el, ringColour) => getComputedStyle(el).boxShadow.includes(ringColour), ring);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`Studio hosted session, ${colorScheme} system theme`, () => {
    test.use({ colorScheme, viewport: { width: 1440, height: 900 } });

    // plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-30, REQ-31, REQ-32, REQ-34, REQ-53,
    // plan-session_list_width/REQ-15, REQ-19, REQ-20, REQ-28, REQ-29 — the Studio subbar, the terminal panel and the footer
    test('at 1440 x 900 the subbar, the terminal panel and the footer have the Studio layout', async ({ page, request }) => {
      await showOnlyOwnSessions(page);
      const folder = await startBillingApi(request);
      await page.goto('/');
      await openFromList(page, folder);
      await page.mouse.move(0, 0);
      const colour = (token: string) => computedColour(page, `var(${token})`);
      const mono = /^["']?Roboto Mono["']?/;
      const main = await box(mainArea(page));

      // subbar: 44 px with its bottom line, padding 0 16, title bar role surface, subtle role line below, across the main area, no avatar (plan-dark_blue_theme/REQ-25)
      const head = header(page);
      expect(await styles(head, ['padding-top', 'padding-bottom', 'padding-right', 'padding-left', 'background-color', 'border-bottom-width', 'border-bottom-color'])).toEqual({
        'padding-top': '0px', 'padding-bottom': '0px', 'padding-right': '16px', 'padding-left': '16px',
        'background-color': await colour('--role-chrome'), 'border-bottom-width': '1px', 'border-bottom-color': await colour('--role-border-subtle'),
      });
      const headBox = await box(head);
      near(headBox.y, main.y, 'header top');
      near(headBox.x, main.x, 'header left');
      near(headBox.width, main.width, 'header width');
      expect(headBox.height, 'header height').toBeCloseTo(44, 0);
      await expect(head.locator('.avatar')).toHaveCount(0);

      // name, then the label chip; no "/", no path, no figures
      const title = head.getByRole('heading', { level: 2 });
      await expect(title).toHaveText('billing-api');
      expect(await styles(title, ['font-size', 'font-weight', 'margin-top', 'margin-bottom'])).toEqual({
        'font-size': '13.5px', 'font-weight': '600', 'margin-top': '0px', 'margin-bottom': '0px',
      });
      await expect(head.getByText('/', { exact: true })).toHaveCount(0);
      await expect(head).not.toContainText(folder);
      const line = head.locator('.mono-chip').filter({ hasText: LABEL });
      await expect(line).toHaveCount(1);
      expect(await styles(line, ['color', 'background-color', 'white-space'])).toEqual({
        color: await colour('--text-secondary'), 'background-color': await colour('--bg-surface-2'), 'white-space': 'nowrap',
      });
      expect(await style(line, 'font-family')).toMatch(mono);
      expect((await box(line)).x).toBeGreaterThan((await box(title)).x);
      await expect(head.getByRole('button')).toHaveText(['', '', /Interrupt/, /Terminate/]);
      await expect(head.getByRole('button').nth(0)).toHaveAccessibleName('Subagents');
      await expect(head.getByRole('button').nth(1)).toHaveAccessibleName('Search');
      await expect(head.getByRole('group', { name: 'Terminal text size' })).toHaveCount(0);

      // the zinc pill of "Idle": its dot, then its name
      const pill = statePill(page, 'Idle');
      expect(await styles(pill, ['background-color', 'color', 'font-size', 'border-top-left-radius'])).toEqual({
        'background-color': 'rgba(113, 113, 122, 0.15)', color: 'rgb(161, 161, 170)', 'font-size': '11px', 'border-top-left-radius': '4px',
      });
      expect(await style(pill, 'font-family')).toMatch(mono);
      await expect(pill.locator('[aria-hidden="true"]')).toHaveCount(1);

      // actions: orange "Interrupt" then rose "Terminate", same shape, 8 px apart, at the right edge inside the padding
      // (plan-session_list_width/REQ-32, REQ-36)
      const interrupt = button(page, 'Interrupt');
      const stop = button(page, 'Terminate');
      const interruptBox = await box(interrupt);
      const stopBox = await box(stop);
      near(stopBox.x, interruptBox.x + interruptBox.width + 8, 'gap between the actions');
      near(stopBox.x + stopBox.width, headBox.x + headBox.width - 16, 'actions at the right edge');
      const looks = [
        { action: interrupt, fill: '--orange-500-15', text: '--orange-400', line: '--orange-500-30' },
        { action: stop, fill: '--rose-500-15', text: '--rose-400', line: '--rose-500-30' },
      ];
      // WebEntry `.button-danger` / `.button-attn` / `.button-interrupt` (plan-dark_blue_theme/REQ-3): `--radius-pill` corners.
      const pillRadius = await page.evaluate(() => {
        const probe = document.createElement('div');
        probe.style.cssText = 'position: absolute; width: var(--radius-pill)';
        document.body.append(probe);
        const width = getComputedStyle(probe).width;
        probe.remove();
        return width;
      });
      expect(pillRadius, 'pill radius in the current look').toBe('5px');
      for (const { action, fill, text, line } of looks) {
        expect(await styles(action, [
          'background-color', 'color', 'border-top-width', 'border-top-color', 'border-top-left-radius', 'padding-top', 'padding-left', 'font-size',
        ])).toEqual({
          'background-color': await colour(fill), color: await colour(text), 'border-top-width': '1px', 'border-top-color': await colour(line),
          'border-top-left-radius': pillRadius, 'padding-top': '4px', 'padding-left': '10px', 'font-size': '11px',
        });
        expect(await style(action, 'font-family')).toMatch(mono);
      }
      await expect(interrupt.locator('svg')).toHaveAttribute('aria-hidden', 'true');
      await expect(interrupt).not.toContainText('■');
      await expect(stop.getByText('■', { exact: true })).toHaveAttribute('aria-hidden', 'true');

      // the terminal panel (plan-dark_blue_theme/REQ-26): terminal background, strong role border, 8 px radius, padding 12, 12 px from every side
      const term = panel(page);
      await expect(term).toHaveAccessibleName('Terminal: billing-api');
      // Opening the session focuses the terminal: the plain border shows once the focus leaves the frame (plan-dark_blue_theme/REQ-27).
      await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await expect.poll(() => style(term, 'border-top-color')).toBe(await colour('--role-border-strong'));
      expect(await styles(term, ['border-top-left-radius', 'background-color', 'border-top-width', 'border-top-color', 'padding-top', 'padding-left'])).toEqual({
        'border-top-left-radius': '8px', 'background-color': await colour('--term-bg'), 'border-top-width': '1px', 'border-top-color': await colour('--role-border-strong'),
        'padding-top': '12px', 'padding-left': '12px',
      });
      const termBox = await box(term);
      near(termBox.y, headBox.y + headBox.height + 12, 'panel top');
      near(termBox.x, main.x + 12, 'panel left');
      near(termBox.width, main.width - 24, 'panel width');

      // the footer (plan-dark_blue_theme/REQ-12): 32 px, padding 0 14, title bar role surface, subtle line above, under the panel, down to the bottom of the main area
      const row = footer(page);
      const rowBox = await box(row);
      near(rowBox.y, termBox.y + termBox.height + 12, 'footer top');
      near(rowBox.height, 32, 'footer height');
      near(rowBox.y + rowBox.height, main.y + main.height, 'footer bottom');
      near(rowBox.x, main.x, 'footer left');
      near(rowBox.width, main.width, 'footer width');
      expect(await styles(row, ['padding-left', 'padding-right', 'background-color', 'border-top-width', 'border-top-color'])).toEqual({
        'padding-left': '14px', 'padding-right': '14px', 'background-color': await colour('--role-chrome'),
        'border-top-width': '1px', 'border-top-color': await colour('--role-border-subtle'),
      });

      // the path in mono 10.5 px (plan-dark_blue_theme/REQ-12), then the zoom controls at the right end; no key hint
      const pathText = row.getByText(folder, { exact: true });
      expect(await styles(pathText, ['font-size', 'color'])).toEqual({ 'font-size': '10.5px', color: await colour('--text-secondary') });
      expect(await style(pathText, 'font-family')).toMatch(mono);
      const zoom = row.getByRole('group', { name: 'Terminal text size' });
      const zoomBox = await box(zoom);
      near(zoomBox.x + zoomBox.width, rowBox.x + rowBox.width - 14, 'zoom controls at the right end');
      expect((await box(pathText)).x).toBeLessThan(zoomBox.x);
      await expect(row.locator('kbd')).toHaveCount(0);
      await expect(row).not.toContainText('Ctrl');
      await expect(page.getByText('back to the list')).toHaveCount(0);
    });
  });
}

// plan-claude_sessions_client-ui_redesign-material3_mock/REQ-30 — scenario "The user interrupts Claude's turn from the header"
test('"Interrupt" on a working session sends Esc to the terminal and gives it the focus', async ({ page, request }) => {
  const folder = await newFolder('turno-in-corso');
  await startViaApi(request, folder);
  await page.goto('/');
  await openFromList(page, folder);
  await page.locator('.xterm-screen').click();
  await page.keyboard.type('WORK');
  await page.keyboard.press('Enter');
  await expect(statePill(page, 'Running')).toBeVisible();
  await expect(terminal(page)).toContainText('TICK1');

  await button(page, 'Interrupt').click();

  await expect(terminal(page)).toContainText('IN:1b');
  await expect(terminalInput(page)).toBeFocused();
  await page.keyboard.type('z');
  await expect(terminal(page)).toContainText('IN:7a');
});

// plan-claude_sessions_client-ui_redesign-material3_mock/REQ-31 — scenario "The user sees no stop actions on an ended session"
test('a session whose process has ended shows its header without "Interrupt" and "Terminate"', async ({ page, request }) => {
  const folder = await newFolder('finita');
  await startViaApi(request, folder);
  await page.goto('/');
  await openFromList(page, folder);
  await expect(button(page, 'Interrupt')).toBeVisible();
  await expect(button(page, 'Terminate')).toBeVisible();
  await page.locator('.xterm-screen').click();
  await page.keyboard.type('/exit');
  await page.keyboard.press('Enter');

  await expect(statePill(page, 'Ended')).toBeVisible();
  await expect(header(page).getByRole('heading', { level: 2 })).toHaveText('finita');
  await expect(header(page).getByRole('button', { name: 'Interrupt' })).toHaveCount(0);
  await expect(header(page).getByRole('button', { name: 'Terminate' })).toHaveCount(0);
});

// plan-claude_sessions_client-ui_redesign-material3_mock/REQ-32, plan-dark_blue_theme/REQ-27; SessionView: the panel shows the focus ring while the terminal has the focus
test('the terminal panel shows the focus ring only while the terminal has the keyboard focus', async ({ page, request }) => {
  await showOnlyOwnSessions(page);
  const folder = await newFolder('anello');
  await startViaApi(request, folder);
  await page.goto('/');
  await openFromList(page, folder);
  await page.locator('.xterm-screen').click();
  await expect(terminalInput(page)).toBeFocused();
  await expect.poll(() => showsRing(page, panel(page))).toBe(true);

  await page.keyboard.press(clientKey('Control+Shift+L'));
  await expect(entry(page, folder)).toBeFocused();
  await expect.poll(() => showsRing(page, panel(page))).toBe(false);
});

// plan-claude_sessions_client-ui_redesign-material3_mock/REQ-33, plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-42,
// plan-session_list_width/REQ-28: Ctrl+Shift+L works with no hint, and the snackbar never resizes the panel
test('Ctrl+Shift+L moves the focus to the list, and the snackbar outside the footer does not change the panel size', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await showOnlyOwnSessions(page);
  const folder = await newFolder('suggerimento');
  await startViaApi(request, folder);
  const waitingId = await startViaApi(request, await newFolder('attende-input'));
  await page.goto('/');
  await openFromList(page, folder);
  await expect(footer(page)).toBeVisible();
  await expect(footer(page)).not.toContainText('Ctrl');
  const before = await box(panel(page));
  near((await box(footer(page))).height, 32, 'footer height without snackbar');

  await postHook(request, waitingId, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
  await expect(snackbar(page)).toBeVisible();
  await expect(footer(page).getByRole('status')).toHaveCount(0);
  near((await box(footer(page))).height, 32, 'footer height with snackbar');
  expect(await box(panel(page))).toEqual(before);

  await page.locator('.xterm-screen').click();
  await page.keyboard.press(clientKey('Control+Shift+L'));
  await expect(entry(page, folder)).toBeFocused();
});

// NeedsInputSnackbar "Rules": at 1280 px a long folder name wraps inside the window minus 40 px; SessionFooter: the end is never cut
test('at 1280 px a long snackbar wraps within the window minus 40 px, and the footer controls stay whole', async ({ page, request }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await showOnlyOwnSessions(page);
  const folder = await newFolder('stretta');
  await startViaApi(request, folder);
  const waitingId = await startViaApi(request, await newFolder(`progetto-${'con-un-nome-molto-lungo-'.repeat(5)}fine`));
  await page.goto('/');
  await openFromList(page, folder);
  await postHook(request, waitingId, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
  await expect(snackbar(page)).toBeVisible();
  await settled(snackbar(page));

  const rowBox = await box(footer(page));
  near(rowBox.height, 32, 'footer height');
  const zoomBox = await box(zoomControls(page));
  expect(zoomBox.x + zoomBox.width, 'zoom controls inside the footer').toBeLessThanOrEqual(rowBox.x + rowBox.width + TOLERANCE);
  expect(await zoomControls(page).evaluate((el) => el.scrollWidth <= el.clientWidth), 'zoom controls not cut').toBe(true);
  const barBox = await box(snackbar(page));
  expect(barBox.width).toBeLessThanOrEqual(1280 - 40 + TOLERANCE);
  expect(barBox.x).toBeGreaterThanOrEqual(20 - TOLERANCE);
  near(1280 - (barBox.x + barBox.width), 20, 'gap to the right edge of the window');
  near(800 - (barBox.y + barBox.height), 20, 'gap to the bottom edge of the window');
  await expect(snackbar(page)).toContainText(`progetto-${'con-un-nome-molto-lungo-'.repeat(5)}fine`);
});

// plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-42: with no session open the snackbar sits 20 px from the bottom right of the window
test('with no session open the snackbar sits 20 px from the bottom right of the window', async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await showOnlyOwnSessions(page);
  const waiting = await newFolder('nessuna-aperta');
  const waitingId = await startViaApi(request, waiting);
  await page.goto('/');
  await expect(entry(page, waiting)).toBeVisible();
  await postHook(request, waitingId, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
  await expect(snackbar(page)).toBeVisible();

  await expect(footer(page)).toHaveCount(0);
  await settled(snackbar(page));
  const bar = await box(snackbar(page));
  near(1440 - (bar.x + bar.width), 20, 'gap to the right edge of the window');
  near(900 - (bar.y + bar.height), 20, 'gap to the bottom edge of the window');
});
