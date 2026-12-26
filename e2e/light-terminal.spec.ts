// e2e of plan-cool_slate_light, batch light-terminal: the text of the Light terminal stays readable, and the terminal follows the theme.
// The fake CLI prints `ANSI<n>` in the 16 ANSI colours, then PALE and BAND in fixed 24-bit colours, on the line COLOURS.
/// <reference lib="dom" />
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, type WebSocketRoute, expect, test } from '@playwright/test';
import { currentView, pageSettled } from './motion';
import { type SettingsChoice, chooseInSettings } from './settings';

// A route handler can still wait on the server when a test ends: its error then must not fail the test.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

type Rgba = [number, number, number, number];

const WHITE = 'rgb(255, 255, 255)';
let projectsRoot: string;
const createdIds: string[] = [];

test.use({ viewport: { width: 1440, height: 900 } });

test.beforeEach(async () => {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-light-terminal-')));
});

test.afterEach(async ({ request }) => {
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
  await rm(projectsRoot, { recursive: true, force: true });
});

const panel = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entry = (page: Page, folder: string) => panel(page).getByRole('button').filter({ has: page.getByTitle(folder, { exact: true }) });
const terminal = (page: Page) => currentView(page).locator('.xterm-rows');
const html = (page: Page) => page.locator('html');
/** The first opaque background from the element up: what the user sees behind it. */
const effectiveBackground = (target: Locator) =>
  target.evaluate((el) => {
    for (let node: Element | null = el; node; node = node.parentElement) {
      const bg = getComputedStyle(node).backgroundColor;
      if (bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return bg;
    }
    return getComputedStyle(document.documentElement).backgroundColor;
  });
const screenBackground = (page: Page) => effectiveBackground(currentView(page).locator('.xterm-screen'));

/** Shows in the page only the sessions of this test, plus the given external entries; returns the external conversation socket. */
async function showOnly(page: Page, externals: object[] = []): Promise<() => Promise<WebSocketRoute>> {
  const own = (session: { folder?: unknown } | undefined) => typeof session?.folder === 'string' && session.folder.startsWith(projectsRoot + path.sep);
  await page.route(
    (url) => url.pathname === '/api/sessions',
    async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const response = await route.fetch();
      await route.fulfill({ response, json: [...((await response.json()) as { folder?: unknown }[]).filter(own), ...externals] });
    },
  );
  await page.routeWebSocket(/\/api\/sessions\/events$/, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((message) => {
      const event = JSON.parse(String(message)) as { type?: string; session?: { folder?: unknown } };
      if (event.type !== 'session' || own(event.session)) ws.send(message);
    });
  });
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket(/\/api\/external-sessions\/[^/]+\/conversation$/, (ws) => {
    socket = ws;
  });
  return async () => {
    await expect.poll(() => socket !== undefined, { message: 'conversation socket connected' }).toBe(true);
    return socket!;
  };
}

async function startViaApi(request: APIRequestContext, name: string): Promise<string> {
  const folder = path.join(projectsRoot, name);
  await mkdir(folder, { recursive: true });
  const response = await request.post('/api/sessions', { data: { path: folder } });
  expect(response.status()).toBe(201);
  createdIds.push(((await response.json()) as { id: string }).id);
  return folder;
}

async function choose(page: Page, choice: SettingsChoice, mark: string): Promise<void> {
  await chooseInSettings(page, choice);
  await expect(html(page)).toHaveAttribute('data-theme', mark);
  await pageSettled(page);
}

/** Records every WebSocket the page opens or closes. */
async function logSockets(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const log: string[] = [];
    (window as unknown as { socketLog: string[] }).socketLog = log;
    const Native = window.WebSocket;
    window.WebSocket = class extends Native {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols);
        log.push(`open ${String(url)}`);
        this.addEventListener('close', () => log.push(`close ${String(url)}`));
      }
    };
  });
  return () => page.evaluate(() => [...(window as unknown as { socketLog: string[] }).socketLog]);
}

/** Opens a hosted session in the given theme and has the fake CLI print its coloured rows. */
async function colouredSession(page: Page, request: APIRequestContext, choice: SettingsChoice | null, mark: string): Promise<string> {
  await showOnly(page);
  const folder = await startViaApi(request, 'colours');
  await page.goto('/');
  if (choice) await choose(page, choice, mark);
  await entry(page, folder).getByTitle(folder, { exact: true }).click();
  await expect(terminal(page)).toContainText(`CWD:${folder}`);
  await page.locator('.xterm-screen').click();
  await page.keyboard.type('COLOURS');
  await page.keyboard.press('Enter');
  await expect(terminal(page)).toContainText('COLOURS-DONE');
  return folder;
}

function parse(value: string): Rgba {
  const hex = value.match(/^#([0-9a-f]{6})$/i)?.[1];
  if (hex) return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(1) as Rgba;
  const m = value.match(/rgba?\(([^)]+)\)/);
  expect(m, `colour ${value}`).not.toBeNull();
  const [r, g, b, a = '1'] = m![1]!.split(/[ ,/]+/).filter(Boolean);
  return [Number(r), Number(g), Number(b), Number(a)];
}

function luminance([r, g, b]: Rgba): number {
  const lin = (c: number) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(parse(a)), luminance(parse(b))].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

type Run = { text: string; color: string; background: string };

/** Every visible span of the terminal rows with its text colour and the background it is drawn on. */
const runs = (page: Page, termBg: string): Promise<Run[]> =>
  terminal(page).evaluate(
    (element, fallback) =>
      [...element.querySelectorAll('span')]
        .filter((span) => (span.textContent ?? '').trim() !== '')
        .map((span) => {
          const s = getComputedStyle(span);
          const transparent = /^rgba\(.*, 0\)$|^transparent$/.test(s.backgroundColor);
          return { text: span.textContent ?? '', color: s.color, background: transparent ? fallback : s.backgroundColor };
        }),
    termBg,
  );

const runOf = async (page: Page, text: string, termBg: string): Promise<Run> => {
  const found = (await runs(page, termBg)).find((run) => run.text.trim() === text);
  expect(found, `the terminal shows ${text}`).toBeDefined();
  return found!;
};

// ---------------------------------------------------------------------------------------------------------------------

// ---------------------------------------------------------------------------------------------------------------------
test.describe('Light hosted terminal', () => {
  // plan-cool_slate_light/REQ-25 — scenario "the hosted terminal turns light", last step
  test('in Light the text Claude Code draws in its own pale colours, on a band too, reaches 4.5:1', async ({ page, request }) => {
    await colouredSession(page, request, 'Light', 'light');
    const pale = await runOf(page, 'PALE', WHITE);
    expect(contrast(pale.color, pale.background), `PALE ${pale.color} on ${pale.background}`).toBeGreaterThanOrEqual(4.5);
    const band = await runOf(page, 'BAND', WHITE);
    expect(contrast(band.color, band.background), `BAND ${band.color} on ${band.background}`).toBeGreaterThanOrEqual(4.5);
    for (const run of await runs(page, WHITE)) {
      expect(contrast(run.color, run.background), `"${run.text}" ${run.color} on ${run.background}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  // plan-cool_slate_light/REQ-20, REQ-14 — scenario "selected text and search matches stay readable"
  test('in Light the selected text and every search match stay readable on the light terminal', async ({ page, request }) => {
    await colouredSession(page, request, 'Light', 'light');
    const rows = terminal(page).locator(':scope > div');
    const first = rows.filter({ hasText: /^ANSI0\s*$/ });
    const last = rows.filter({ hasText: /^BAND\s*$/ });
    const from = (await first.boundingBox())!;
    const to = (await last.boundingBox())!;
    await page.mouse.move(from.x + 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + 60, to.y + to.height / 2, { steps: 8 });
    await page.mouse.up();
    const selectionBg = await page.locator('.xterm-selection div').first().evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(selectionBg, 'a selection is drawn').not.toBe('rgba(0, 0, 0, 0)');
    const selected = (await runs(page, WHITE)).filter((run) => /^(ANSI\d+|PALE|BAND)$/.test(run.text.trim()));
    expect(selected).toHaveLength(18);
    for (const run of selected) {
      expect(contrast(run.color, selectionBg), `selected "${run.text}" ${run.color} on ${selectionBg}`).toBeGreaterThanOrEqual(4.5);
    }

    await currentView(page).locator('header').getByRole('button', { name: 'Search', exact: true }).click();
    const search = page.getByRole('search', { name: 'Terminal search' });
    await page.keyboard.type('ANSI1');
    await expect(search.getByRole('status')).toHaveText(/ of 7$/);
    await expect.poll(async () => (await runs(page, WHITE)).filter((run) => run.background !== WHITE).length).toBeGreaterThan(0);
    const highlighted = (await runs(page, WHITE)).filter((run) => run.background !== WHITE);
    for (const run of highlighted) {
      expect(contrast(run.color, run.background), `highlighted "${run.text}" ${run.color} on ${run.background}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  // plan-cool_slate_light/REQ-24, REQ-13, REQ-25, SessionView theme change — scenario "Dark and Dark Blue keep the dark terminal"
  test('switching from Light to Dark, then Dark Blue, changes the terminal at once, with no reconnection', async ({ page, request }) => {
    const sockets = await logSockets(page);
    await colouredSession(page, request, 'Light', 'light');
    const lightBackground = await screenBackground(page);
    const before = await sockets();

    for (const [choice, mark] of [['Dark', 'dark'], ['Dark Blue', 'dark-blue']] as const) {
      await choose(page, choice, mark);
      await expect.poll(() => screenBackground(page), { message: `${choice} terminal` }).not.toBe(lightBackground);
    }

    await choose(page, 'Light', 'light');
    await expect.poll(() => screenBackground(page)).toBe(lightBackground);
    const pale = await runOf(page, 'PALE', WHITE);
    expect(contrast(pale.color, WHITE), 'back in Light the pale text is lifted again').toBeGreaterThanOrEqual(4.5);

    await expect(terminal(page)).toContainText('ANSI0');
    await expect(terminal(page)).not.toContainText('[Session disconnected]');
    expect(await sockets(), 'no connection opened or closed').toEqual(before);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
