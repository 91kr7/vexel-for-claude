// e2e of plan-light_theme, batch light-theme. Expected values come from the REQs, the specs ThemeTokens, ThemeStore,
// SettingsButton, ThemeSection, TopBar, WebEntry and SessionView.
/// <reference lib="dom" />
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, type WebSocketRoute, expect, test } from '@playwright/test';
import { pageSettled } from './motion';
import { cardOf, chooseInSettings, settingsButton, settingsPopup } from './settings';

// A route handler can still wait on the server when a test ends: its error then must not fail the test.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

type Box = { x: number; y: number; width: number; height: number };
type Rgba = [number, number, number, number];

const CONVERSATION = /\/api\/external-sessions\/[^/]+\/conversation$/;

let projectsRoot: string;
const createdIds: string[] = [];

// The page starts dark: the config gives the browser a saved dark choice (REQ-17). A dark system theme: the client must not follow it.
test.use({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });

test.beforeEach(async () => {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-light-')));
});

test.afterEach(async ({ request }) => {
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
  await rm(projectsRoot, { recursive: true, force: true });
});
const button = (scope: Locator, name: string) => scope.getByRole('button', { name, exact: true });
const rail = (page: Page) => page.getByRole('navigation', { name: 'Main Navigation' });
const panel = (page: Page) => page.getByRole('region', { name: 'Session List' });
const mainArea = (page: Page) => page.getByRole('main');
const entry = (page: Page, folder: string) => panel(page).getByRole('button').filter({ has: page.getByTitle(folder, { exact: true }) });
const terminal = (page: Page) => page.locator('.xterm-rows');
const snackbar = (page: Page) => page.getByRole('status').filter({ hasText: 'needs your input' });

/** Shows in the page only the sessions of this test, plus the given external entries. Returns the conversation socket getter. */
async function showOnly(page: Page, externals: object[] = []): Promise<() => Promise<WebSocketRoute>> {
  const own = (session: { folder?: unknown } | undefined) => typeof session?.folder === 'string' && session.folder.startsWith(projectsRoot + path.sep);
  await page.route(
    (url) => url.pathname === '/api/sessions',
    async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const response = await route.fetch();
      const sessions = (await response.json()) as { folder?: unknown }[];
      await route.fulfill({ response, json: [...sessions.filter(own), ...externals] });
    },
  );
  await page.routeWebSocket(/\/api\/sessions\/events$/, (ws) => {
    const server = ws.connectToServer();
    server.onMessage((message) => {
      const frame = JSON.parse(String(message)) as { type?: string; session?: { folder?: unknown } };
      if (frame.type !== 'session' || own(frame.session)) ws.send(message);
    });
  });
  let socket: WebSocketRoute | undefined;
  await page.routeWebSocket(CONVERSATION, (ws) => {
    socket = ws;
  });
  return async () => {
    await expect.poll(() => socket !== undefined, { message: 'conversation socket connected' }).toBe(true);
    return socket!;
  };
}

async function newFolder(name: string): Promise<string> {
  const folder = path.join(projectsRoot, name);
  await mkdir(folder, { recursive: true });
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

async function openFromList(page: Page, folder: string): Promise<void> {
  await entry(page, folder).getByTitle(folder, { exact: true }).click();
  await expect(terminal(page)).toContainText(`CWD:${folder}`);
}

async function box(locator: Locator): Promise<Box> {
  const b = await locator.boundingBox();
  expect(b, 'element is rendered').not.toBeNull();
  return b!;
}

const style = (target: Locator, property: string, pseudo?: string) =>
  target.evaluate((el, [p, ps]) => getComputedStyle(el, ps ?? null).getPropertyValue(p!), [property, pseudo] as const);

/** Background of the element, or of the first ancestor that paints one. */
async function effectiveBackground(target: Locator): Promise<string> {
  return target.evaluate((el) => {
    for (let node: Element | null = el; node; node = node.parentElement) {
      const bg = getComputedStyle(node).backgroundColor;
      if (bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return bg;
    }
    return getComputedStyle(document.documentElement).backgroundColor;
  });
}

/** Parses `rgb()`, `rgba()` and `color(srgb …)` into 0–255 channels and alpha. */
function parse(value: string): Rgba {
  const srgb = value.match(/color\(srgb\s+([^)]+)\)/);
  if (srgb) {
    const [r, g, b, a = '1'] = srgb[1]!.split(/[\s/]+/).filter(Boolean);
    return [Number(r) * 255, Number(g) * 255, Number(b) * 255, Number(a)];
  }
  const m = value.match(/rgba?\(([^)]+)\)/);
  expect(m, `colour ${value}`).not.toBeNull();
  const [r, g, b, a = '1'] = m![1]!.split(/[ ,/]+/).filter(Boolean);
  return [Number(r), Number(g), Number(b), Number(a)];
}

function luminance([r, g, b]: Rgba): number {
  const lin = (c: number) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

async function toLight(page: Page): Promise<void> {
  await chooseInSettings(page, 'Light');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
}

/** The visible text of `scope`, outside the terminal, with a contrast under 4.5:1 on what is painted below it. */
async function lowContrastText(scope: Locator): Promise<string[]> {
  return scope.evaluate((root) => {
    type C = [number, number, number, number];
    const parseC = (v: string): C | null => {
      const srgb = v.match(/color\(srgb\s+([^)]+)\)/);
      if (srgb) {
        const [r, g, b, a = '1'] = srgb[1]!.split(/[\s/]+/).filter(Boolean);
        return [Number(r) * 255, Number(g) * 255, Number(b) * 255, Number(a)];
      }
      const m = v.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const [r, g, b, a = '1'] = m[1]!.split(/[ ,/]+/).filter(Boolean);
      return [Number(r), Number(g), Number(b), Number(a)];
    };
    const overC = ([r, g, b, a]: C, [br, bg, bb]: C): C => [r * a + br * (1 - a), g * a + bg * (1 - a), b * a + bb * (1 - a), 1];
    const lum = ([r, g, b]: C) => {
      const lin = (c: number) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
      return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    };
    const ratio = (a: C, b: C) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi! + 0.05) / (lo! + 0.05);
    };
    const describe = (el: Element) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''} "${(el.textContent ?? '').trim().slice(0, 30)}"`;
    const inTerminal = (el: Element) => !!el.closest('.xterm') || !!el.closest('[role="region"][aria-label^="Terminal"]');
    const lowContrast: string[] = [];
    for (const el of [root, ...root.querySelectorAll('*')]) {
      if (inTerminal(el) || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      const s = getComputedStyle(el);

      const ownText = [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== '');
      if (!ownText || el.closest('button:disabled')) continue;
      const layers: C[] = [];
      let image = false;
      for (let node: Element | null = el; node; node = node.parentElement) {
        const ns = getComputedStyle(node);
        if (ns.backgroundImage !== 'none') image = true;
        const bg = parseC(ns.backgroundColor);
        if (bg && bg[3] > 0) layers.push(bg);
        if (bg && bg[3] >= 1) break;
      }
      if (image) continue;
      let base: C = [255, 255, 255, 1];
      for (const layer of layers.reverse()) base = overC(layer, base);
      const fg = parseC(s.color);
      if (!fg) continue;
      const r = ratio(overC(fg, base), base);
      if (r < 4.5) lowContrast.push(`${describe(el)}: ${s.color} on rgb(${base.slice(0, 3).map(Math.round).join(', ')}) = ${r.toFixed(2)}`);
    }
    return lowContrast;
  });
}

// ---------------------------------------------------------------------------------------------------------------------
test.describe('theme choice', () => {
  // REQ-3: the whole client changes at once, without a reload
  test('choosing "Light" in the settings changes the theme at once, without a reload', async ({ page }) => {
    await showOnly(page);
    await page.goto('/');
    await expect(rail(page)).toBeVisible();
    let navigations = 0;
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) navigations += 1;
    });
    await page.evaluate(() => ((window as unknown as { pageMarker: number }).pageMarker = 42));
    await settingsButton(page).click();
    await cardOf(settingsPopup(page).getByRole('radio', { name: 'Light', exact: true })).click();
    // The change dissolves (ColorDissolve): the mark moves once the old picture is taken, a frame or more after the click.
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(await page.evaluate(() => (window as unknown as { pageMarker?: number }).pageMarker), 'the page did not reload').toBe(42);
    expect(navigations).toBe(0);
  });

  // REQ-4, REQ-12 — scenario "The user switches the client to the light theme"
  test('switching to light keeps the open session running, its connection and the list scroll position, and the terminal panel turns light', async ({ page, request }) => {
    await page.setViewportSize({ width: 1440, height: 420 });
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
    await showOnly(page);
    const folders: string[] = [];
    for (let i = 0; i < 10; i++) folders.push(await newFolder(`scroll-${String(i).padStart(2, '0')}`));
    for (const folder of folders) await startViaApi(request, folder);
    await page.goto('/');
    const open = folders[0]!;
    await openFromList(page, open);

    const scroller = await panel(page).evaluateHandle((el) => {
      const all = [el, ...el.querySelectorAll('*')] as HTMLElement[];
      return all.find((n) => n.scrollHeight > n.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(n).overflowY)) ?? null;
    });
    expect(await scroller.evaluate((n) => n !== null), 'the session list scrolls').toBe(true);
    // The start cascade offsets the entries while it plays (plan-ui_transitions/REQ-16): the list scrolls at rest.
    await pageSettled(page);
    await scroller.evaluate((n) => n!.scrollTo(0, n!.scrollHeight));
    const scrollTop = await scroller.evaluate((n) => n!.scrollTop);
    expect(scrollTop).toBeGreaterThan(0);
    const region = page.getByRole('region', { name: `Terminal: ${path.basename(open)}` });
    await expect(region).toBeVisible();
    const sockets = await page.evaluate(() => [...(window as unknown as { socketLog: string[] }).socketLog]);
    const regionBefore = await box(region);

    await chooseInSettings(page, 'Light');
    await page.waitForTimeout(500);

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    expect(await scroller.evaluate((n) => n!.scrollTop), 'the list keeps its scroll position').toBe(scrollTop);
    await expect(region, 'the same session stays open').toBeVisible();
    await expect(terminal(page)).toContainText(`CWD:${open}`);
    await expect(terminal(page)).not.toContainText('[Session disconnected]');
    expect(await page.evaluate(() => [...(window as unknown as { socketLog: string[] }).socketLog]), 'no connection opened or closed').toEqual(sockets);
    expect(await box(region), 'the terminal panel does not move').toEqual(regionBefore);

    // plan-cool_slate_light/REQ-17: the panel turns light
    expect(luminance(parse(await effectiveBackground(page.locator('.xterm-screen'))))).toBeGreaterThan(0.5);
  });

  // REQ-5, REQ-13 — scenario "The user goes back to the dark theme with the keyboard", through the settings popup (plan-settings_dialog/REQ-11)
  test('with the keyboard the settings button and the theme radios show the focus ring and change the theme', async ({ page }) => {
    await showOnly(page);
    await page.goto('/');
    await expect(button(mainArea(page), 'New Session')).toBeVisible();
    // The list must have loaded: a shot of "Loading…" would differ from the one taken after the change.
    await expect(panel(page).getByText('No sessions.', { exact: true })).toBeVisible();

    const sw = settingsButton(page);
    for (let i = 0; i < 30 && !(await sw.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(sw).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(settingsPopup(page)).toBeVisible();
    await page.keyboard.press('Tab');
    const dark = settingsPopup(page).getByRole('radio', { name: 'Dark', exact: true });
    const light = settingsPopup(page).getByRole('radio', { name: 'Light', exact: true });
    await expect(dark).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect(light).toBeChecked();
    await expect(light).toBeFocused();

    expect(await light.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
    expect(await style(light, 'outline-style')).not.toBe('none');

    await page.keyboard.press('ArrowDown');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(dark).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(settingsPopup(page)).toHaveCount(0);
    await expect(sw).toBeFocused();
    expect(await sw.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------------------------------

// ---------------------------------------------------------------------------------------------------------------------
test.describe('light screens', () => {
  // REQ-6, REQ-8, REQ-12, REQ-14, REQ-16: list rows in every state, the open hosted session and the snackbar
  test('with sessions in every state and a hosted session open, all text reaches 4.5:1', async ({ page, request }) => {
    const external = { id: 'ext-light-1', folder: '/srv/external/mobile-app', label: 'Refactor', state: 'idle', lastActivity: new Date().toISOString(), external: true };
    await showOnly(page, [external]);
    const working = await newFolder('working-row');
    const idle = await newFolder('idle-row');
    const ended = await newFolder('ended-row');
    const asking = await newFolder('asking-row');
    const workingId = await startViaApi(request, working);
    await startViaApi(request, idle);
    const endedId = await startViaApi(request, ended);
    const askingId = await startViaApi(request, asking);
    await postHook(request, workingId, { hook_event_name: 'UserPromptSubmit', prompt: 'run the tests' });
    await expect((await request.post(`/api/sessions/${endedId}/stop`)).status()).toBeLessThan(300);
    await page.goto('/');
    await toLight(page);
    await openFromList(page, working);
    await postHook(request, askingId, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
    await expect(snackbar(page)).toBeVisible();
    await expect(entry(page, ended)).toContainText('Ended');

    const lowContrast = await lowContrastText(page.locator('body'));
    expect(lowContrast, 'text under 4.5:1').toEqual([]);
  });

  // REQ-6, REQ-14, REQ-16 — scenario "An external session reads well in the light theme"
  test('all text of an external session with tool calls reaches 4.5:1', async ({ page }) => {
    const external = { id: 'ext-light-2', folder: '/srv/external/shop', label: 'Add the cart', state: 'idle', lastActivity: new Date().toISOString(), external: true };
    const socket = await showOnly(page, [external]);
    await page.goto('/');
    await toLight(page);
    await entry(page, external.folder).getByTitle(external.folder, { exact: true }).click();
    (await socket()).send(
      JSON.stringify({
        type: 'items',
        items: [
          { kind: 'user', text: 'Run the tests', timestamp: new Date().toISOString() },
          { kind: 'assistant', text: 'Running `npm test` now.' },
          { kind: 'tool_call', name: 'Bash', summary: 'npm test', id: 'tool-1' },
          { kind: 'tool_result', text: 'Error: 2 tests failed', truncated: false, toolUseId: 'tool-1', isError: true },
          { kind: 'tool_call', name: 'Read', summary: 'src/cart.ts', id: 'tool-2' },
          { kind: 'tool_result', text: 'export const cart = [];', truncated: false, toolUseId: 'tool-2', isError: false },
        ],
      }),
    );
    await expect(mainArea(page).getByRole('article', { name: 'You', exact: true })).toContainText('Run the tests');
    for (const name of ['Tool: Bash', 'Tool: Read']) {
      const toggle = mainArea(page).getByRole('article', { name }).getByRole('button').first();
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    }
    const output = mainArea(page).getByText('Error: 2 tests failed', { exact: true });
    await expect(output).toBeVisible();
    const lowContrast = await lowContrastText(mainArea(page));
    expect(lowContrast, 'text under 4.5:1').toEqual([]);
  });
});
