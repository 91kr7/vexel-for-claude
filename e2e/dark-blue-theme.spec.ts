// e2e of plan-dark_blue_theme, batch dark-blue: REQ-30, REQ-31, REQ-34 to REQ-42 in the browser. Expected values come from
// the REQs and the specs ThemeTokens, ThemeStore, ThemeSection, WebEntry, SessionView and Windows11Look. The first frame and
// the remembered choice (REQ-32, REQ-33, REQ-35) are in remembered-theme.spec.ts, the desktop part in desktop-window.spec.ts.
/// <reference lib="dom" />
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, expect, test } from '@playwright/test';
import { clientKey } from './client-keys';
import { pageSettled } from './motion';
import { cardOf, chooseInSettings, settingsButton, settingsPopup } from './settings';

// A route handler can still wait on the server when a test ends: its error then must not fail the test.
test.afterEach(async ({ page }) => {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
});

// Headless Chromium hides scrollbars by default; the scrollbar thumb test needs them drawn.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } });

let projectsRoot: string;
const createdIds: string[] = [];

// The browser starts in Dark: the config gives it a saved dark choice. A light system theme: Dark Blue must not follow it.
test.use({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });

test.beforeEach(async () => {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-dark-blue-')));
});

test.afterEach(async ({ request }) => {
  for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
  await rm(projectsRoot, { recursive: true, force: true });
});
const rail = (page: Page) => page.getByRole('navigation', { name: 'Main Navigation' });
const panel = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entry = (page: Page, folder: string) => panel(page).getByRole('button').filter({ has: page.getByTitle(folder, { exact: true }) });
const terminal = (page: Page) => page.locator('.xterm-rows');
const terminalRegion = (page: Page, folder: string) => page.getByRole('region', { name: `Terminal: ${path.basename(folder)}` });
const html = (page: Page) => page.locator('html');

/** Shows in the page only the sessions of this test, so other specs running on the same server do not change the list. */
async function showOnly(page: Page): Promise<void> {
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

async function toDarkBlue(page: Page): Promise<void> {
  await chooseInSettings(page, 'Dark Blue');
  await expect(html(page)).toHaveAttribute('data-theme', 'dark-blue');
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
      let base: C = [0, 0, 0, 1];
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
  // REQ-30, ThemeSection: three cards in order, each with its own preview, the active one checked
  test('Settings > Appearance offers Light, Dark and Dark Blue, and checks the active one', async ({ page }) => {
    await page.goto('/');
    await chooseInSettings(page, 'Light');
    await settingsButton(page).click();
    const popup = settingsPopup(page);
    await popup.getByRole('tab', { name: 'Appearance', exact: true }).click();
    const group = popup.getByRole('group', { name: 'Theme', exact: true });
    await expect(group.getByRole('radio')).toHaveCount(3);
    const names = await group.getByRole('radio').evaluateAll((radios) => radios.map((r) => r.closest('label')?.textContent?.trim()));
    expect(names).toEqual(['Light', 'Dark', 'Dark Blue']);
    await expect(group.getByRole('radio', { name: 'Light', exact: true })).toBeChecked();
    await expect(group.getByRole('radio', { name: 'Dark Blue', exact: true })).not.toBeChecked();
  });

  // REQ-31, REQ-36, REQ-38, REQ-30 — scenario "the user switches to Dark Blue"
  test('choosing Dark Blue with a session open restyles the client and the terminal at once, keeping the session, the dialog and the list scroll', async ({ page, request }) => {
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
    for (let i = 0; i < 10; i++) folders.push(await newFolder(`blue-${String(i).padStart(2, '0')}`));
    for (const folder of folders) await startViaApi(request, folder);
    await page.goto('/');
    await expect(html(page)).toHaveAttribute('data-theme', 'dark');
    const open = folders[0]!;
    await openFromList(page, open);
    const region = terminalRegion(page, open);
    const darkTerminal = await effectiveBackground(page.locator('.xterm-screen'));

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
    const sockets = await page.evaluate(() => [...(window as unknown as { socketLog: string[] }).socketLog]);
    const reloads = await page.evaluate(() => performance.getEntriesByType('navigation').length);

    await settingsButton(page).click();
    const popup = settingsPopup(page);
    await popup.getByRole('tab', { name: 'Appearance', exact: true }).click();
    const darkBlue = popup.getByRole('radio', { name: 'Dark Blue', exact: true });
    await cardOf(darkBlue).click();

    await expect(html(page)).toHaveAttribute('data-theme', 'dark-blue');
    await expect(darkBlue).toBeChecked();
    await expect(popup, 'the settings dialog stays open').toBeVisible();
    // The terminal takes the new colours at once (REQ-38), with no new connection (REQ-31).
    await expect.poll(() => effectiveBackground(page.locator('.xterm-screen')), { timeout: 15_000 }).not.toBe(darkTerminal);
    await popup.getByRole('button', { name: 'Close (Esc)', exact: true }).click();
    await expect(popup).toHaveCount(0);

    await page.waitForTimeout(300);
    expect(await scroller.evaluate((n) => n!.scrollTop), 'the list keeps its scroll position').toBe(scrollTop);
    await expect(region, 'the same session stays open').toBeVisible();
    await expect(terminal(page)).toContainText(`CWD:${open}`);
    await expect(terminal(page)).not.toContainText('[Session disconnected]');
    expect(await page.evaluate(() => [...(window as unknown as { socketLog: string[] }).socketLog]), 'no connection opened or closed').toEqual(sockets);
    expect(await page.evaluate(() => performance.getEntriesByType('navigation').length), 'no reload').toBe(reloads);
  });
});

// ---------------------------------------------------------------------------------------------------------------------
test.describe('first start and shortcut', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  // REQ-34, REQ-35 — scenario "the shortcut cycles three themes"
  test('with nothing saved the client starts in Dark Blue, and the theme shortcut cycles Light, Dark, Dark Blue', async ({ page }) => {
    await page.goto('/');
    await expect(rail(page)).toBeVisible();
    await expect(html(page)).toHaveAttribute('data-theme', 'dark-blue');
    const seen: (string | null)[] = [];
    for (let i = 0; i < 3; i++) {
      const before = await html(page).getAttribute('data-theme');
      await page.keyboard.press(clientKey('Alt+KeyA'));
      await expect(html(page)).not.toHaveAttribute('data-theme', before!);
      seen.push(await html(page).getAttribute('data-theme'));
    }
    expect(seen).toEqual(['light', 'dark', 'dark-blue']);
    expect(await page.evaluate(() => localStorage.getItem('ai-client.theme')), 'each shortcut press saves the theme').toBe('dark-blue');
  });
});

// ---------------------------------------------------------------------------------------------------------------------
test.describe('Dark Blue palette', () => {
  // WebEntry, REQ-40: the colour scheme is dark in Dark Blue, whatever the system theme
  test('Dark Blue uses the dark colour scheme on a light system', async ({ page }) => {
    await page.goto('/');
    await toDarkBlue(page);
    expect(await style(html(page), 'color-scheme')).toBe('dark');
    await chooseInSettings(page, 'Light');
    expect(await style(html(page), 'color-scheme')).toBe('light');
  });
});

// ---------------------------------------------------------------------------------------------------------------------
test.describe('Dark Blue screens', () => {
  // REQ-36, REQ-37, REQ-41: list in every state and an open session, no Dark colour left, all text readable
  test('with sessions in every state and one open, all text reaches 4.5:1', async ({ page, request }) => {
    await showOnly(page);
    const working = await newFolder('working-row');
    const ended = await newFolder('ended-row');
    const asking = await newFolder('asking-row');
    await startViaApi(request, await newFolder('idle-row'));
    const workingId = await startViaApi(request, working);
    const endedId = await startViaApi(request, ended);
    const askingId = await startViaApi(request, asking);
    await postHook(request, workingId, { hook_event_name: 'UserPromptSubmit', prompt: 'run the tests' });
    expect((await request.post(`/api/sessions/${endedId}/stop`)).status()).toBeLessThan(300);
    await page.goto('/');
    await toDarkBlue(page);
    await openFromList(page, working);
    await postHook(request, askingId, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
    await expect(entry(page, asking)).toContainText('Needs Input');
    await expect(entry(page, ended)).toContainText('Ended');

    const lowContrast = await lowContrastText(page.locator('body'));
    expect(lowContrast, 'text under 4.5:1').toEqual([]);
  });

  // REQ-42: every control reached with Tab shows a visible focus indicator
  test('every control reached with Tab in Dark Blue shows a visible focus', async ({ page, request }) => {
    await showOnly(page);
    const folder = await newFolder('tab-focus');
    await startViaApi(request, folder);
    await page.goto('/');
    await toDarkBlue(page);
    await openFromList(page, folder);
    await page.locator('body').click({ position: { x: 1, y: 1 } });
    const missing: string[] = [];
    let reached = 0;
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      await page.waitForTimeout(200);
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body || el.closest('.xterm')) return null;
        const own = getComputedStyle(el);
        const after = getComputedStyle(el, '::after');
        const ring = (s: CSSStyleDeclaration) => (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none';
        const label = `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}"`;
        return { label, visible: ring(own) || ring(after) || el.closest('label') !== null && ring(getComputedStyle(el.closest('label')!)) };
      });
      if (!info) continue;
      reached++;
      if (!info.visible) missing.push(info.label);
    }
    expect(reached, 'Tab reaches controls').toBeGreaterThan(5);
    expect(missing, 'controls with no visible focus').toEqual([]);
  });
});
