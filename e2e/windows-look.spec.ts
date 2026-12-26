// e2e of plan-wsl_support, batch windows-look, and of plan-golden_gate_dots, batch alignment (REQ-24), in the browser: the look choice of the settings popup (plan-settings_dialog), LookStore, the early look mark, Windows11Look and
// the Windows-style WindowButtons. A fake `window.desktopBridge` makes the page behave as in the desktop window; the real
// window is checked in e2e/desktop-window.spec.ts. The window manager's drag and double click are checked by hand.
import { mkdir, mkdtemp, realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { type APIRequestContext, type Locator, type Page, expect, test } from '@playwright/test';
import { cardOf, chooseInSettings, settingsButton, settingsPopup } from './settings';

type Look = 'vexel' | 'windows11';
type Rgb = [number, number, number];

const LOOK_KEY = 'ai-client.look';

const topBar = (page: Page) => page.getByRole('banner');
const lookMark = (page: Page) => page.locator('html').getAttribute('data-look');
const list = (page: Page) => page.getByRole('region', { name: 'Session List' });
const entry = (page: Page, folder: string) => list(page).getByRole('button').filter({ has: page.getByTitle(folder, { exact: true }) });
const terminalRows = (page: Page) => page.locator('.xterm-rows');
const terminalInput = (page: Page) => page.locator('.xterm-helper-textarea');

function windowButtons(scope: Page | Locator) {
  return {
    close: scope.getByRole('button', { name: 'Close', exact: true }),
    minimize: scope.getByRole('button', { name: 'Minimize', exact: true }),
    maximize: scope.getByRole('button', { name: 'Maximize', exact: true }),
    restore: scope.getByRole('button', { name: 'Restore', exact: true }),
  };
}

/** Saves a look choice before the page loads, as an earlier visit would. */
async function chooseLook(page: Page, look: Look): Promise<void> {
  await page.addInitScript(([key, value]) => localStorage.setItem(key, value), [LOOK_KEY, look] as const);
}

async function installFakeBridge(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const calls: string[] = [];
    let listeners: ((maximized: boolean) => void)[] = [];
    Object.assign(window, {
      windowCalls: calls,
      emitMaximized: (value: boolean) => listeners.forEach((listener) => listener(value)),
      desktopBridge: {
        reportOpenSession: () => {},
        onOpenSession: () => () => {},
        closeWindow: () => calls.push('close'),
        minimizeWindow: () => calls.push('minimize'),
        toggleMaximizeWindow: () => calls.push('toggle-maximize'),
        isWindowMaximized: () => Promise.resolve(false),
        onWindowMaximizedChange: (listener: (maximized: boolean) => void) => {
          listeners.push(listener);
          return () => {
            listeners = listeners.filter((other) => other !== listener);
          };
        },
      },
    });
  });
}

const windowCalls = (page: Page) => page.evaluate(() => (window as unknown as { windowCalls: string[] }).windowCalls);
const emitMaximized = (page: Page, value: boolean) => page.evaluate((v) => (window as unknown as { emitMaximized: (v: boolean) => void }).emitMaximized(v), value);

/** Records every value the root `data-look` mark takes from the very start of the document. */
async function recordLookMarks(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const marks: (string | null)[] = [];
    (window as unknown as { lookMarks: (string | null)[] }).lookMarks = marks;
    new MutationObserver(() => marks.push(document.documentElement.getAttribute('data-look'))).observe(document, {
      attributes: true,
      attributeFilter: ['data-look'],
      subtree: true,
    });
  });
}
const lookMarks = (page: Page) => page.evaluate(() => (window as unknown as { lookMarks: (string | null)[] }).lookMarks);

/** The computed colour of each token, as `rgb(...)`/`rgba(...)`. */
async function tokens(page: Page, names: string[]): Promise<Record<string, string>> {
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg-canvas').trim()), { message: 'the stylesheet applies' }).not.toBe('');
  return page.evaluate((list) => {
    const probe = document.createElement('div');
    document.body.append(probe);
    const out: Record<string, string> = {};
    for (const name of list) {
      probe.style.color = '';
      probe.style.color = `var(${name})`;
      out[name] = getComputedStyle(probe).color;
    }
    probe.remove();
    return out;
  }, names);
}

const rgbOf = (colour: string): Rgb => {
  const [r, g, b] = (colour.match(/[\d.]+/g) ?? []).map(Number);
  return [r!, g!, b!];
};
const luminance = ([r, g, b]: Rgb) =>
  [r, g, b].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
const contrast = (a: string, b: string) => {
  const [la, lb] = [luminance(rgbOf(a)), luminance(rgbOf(b))];
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

async function setTheme(page: Page, theme: 'dark' | 'light'): Promise<void> {
  await expect(settingsButton(page)).toBeVisible();
  if ((await page.locator('html').getAttribute('data-theme')) !== theme) await chooseInSettings(page, theme === 'light' ? 'Light' : 'Dark');
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}

async function setLook(page: Page, look: Look): Promise<void> {
  await expect(settingsButton(page)).toBeVisible();
  if ((await lookMark(page)) !== look) await chooseInSettings(page, look === 'windows11' ? 'Windows 11' : 'macOS');
  await expect(page.locator('html')).toHaveAttribute('data-look', look);
}

/** The look the settings popup shows as chosen; the popup closes again. */
async function expectChosenLook(page: Page, choice: 'macOS' | 'Windows 11'): Promise<void> {
  await settingsButton(page).click();
  await settingsPopup(page).getByRole('tab', { name: 'Appearance', exact: true }).click();
  await expect(settingsPopup(page).getByRole('radio', { name: choice, exact: true })).toBeChecked();
  await page.keyboard.press('Escape');
  await expect(settingsPopup(page)).toHaveCount(0);
}

/** Presses Tab until the target has the focus, as a keyboard user does. */
async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 40 && !(await target.evaluate((e) => e === document.activeElement)); i += 1) await page.keyboard.press('Tab');
  await expect(target, 'reached with Tab').toBeFocused();
}

/** Whether the focused element draws a visible focus indicator: an outline or a box-shadow. */
const showsFocus = (target: Locator) =>
  target.evaluate((e) => {
    const s = getComputedStyle(e);
    return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none';
  });

/** The window area at a point, as Chromium builds it for Electron: the last element in document order that declares a value over the point wins. */
function regionAt(page: Page, x: number, y: number): Promise<string> {
  return page.evaluate(
    ([px, py]) => {
      let region = 'none';
      for (const element of document.querySelectorAll('*')) {
        const value = getComputedStyle(element).getPropertyValue('-webkit-app-region');
        if (value !== 'drag' && value !== 'no-drag') continue;
        const box = element.getBoundingClientRect();
        if (px >= box.left && px < box.right && py >= box.top && py < box.bottom) region = value;
      }
      return region;
    },
    [x, y] as const,
  );
}
const centreRegion = async (page: Page, target: Locator) => {
  const box = (await target.boundingBox())!;
  return regionAt(page, box.x + box.width / 2, box.y + box.height / 2);
};

test.describe('Look choice and look store', () => {
  // plan-wsl_support/REQ-24, REQ-16: with no saved choice the client shows the current look
  test('a first visit shows the current look: the root carries "vexel" and the settings show macOS', async ({ page }) => {
    await recordLookMarks(page);
    await page.goto('/');
    await expect(settingsButton(page)).toBeVisible();
    expect(await lookMark(page)).toBe('vexel');
    await expectChosenLook(page, 'macOS');
    expect(await page.evaluate((key) => localStorage.getItem(key), LOOK_KEY), 'nothing saved before a choice').toBeNull();
    expect(new Set(await lookMarks(page)), 'the page never carries the Windows 11 mark').toEqual(new Set(['vexel']));
  });

  // plan-wsl_support/REQ-19, REQ-20, REQ-22, plan-settings_dialog/REQ-13, REQ-15: a choice switches the whole page, no reload, and saves it.
  // plan-ui_transitions/REQ-14: the switch lands through a short colour dissolve, so the checks wait for it.
  test('choosing "Windows 11" shows the Windows 11 look at once without a reload and saves it; choosing "macOS" brings back the current look', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => Object.assign(window, { sameDocument: true }));
    await settingsButton(page).click();
    await settingsPopup(page).getByRole('tab', { name: 'Appearance', exact: true }).click();
    const windows11 = settingsPopup(page).getByRole('radio', { name: 'Windows 11', exact: true });
    const macOS = settingsPopup(page).getByRole('radio', { name: 'macOS', exact: true });
    await expect(macOS).toBeChecked();

    await cardOf(windows11).click();
    await expect.poll(() => lookMark(page), { timeout: 15_000 }).toBe('windows11');
    await expect(windows11).toBeChecked();
    await expect(settingsPopup(page), 'the popup stays open').toBeVisible();
    expect(await page.evaluate((key) => localStorage.getItem(key), LOOK_KEY)).toBe('windows11');
    // plan-unified_ui/REQ-3: the Windows 11 look keeps its own font
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).fontFamily), { message: 'the page text takes Segoe UI' }).toContain('Segoe UI');

    await cardOf(macOS).click();
    await expect(macOS).toBeChecked();
    await expect.poll(() => lookMark(page), { timeout: 15_000 }).toBe('vexel');
    expect(await page.evaluate((key) => localStorage.getItem(key), LOOK_KEY)).toBe('vexel');
    expect(await page.evaluate(() => (window as unknown as { sameDocument?: boolean }).sameDocument), 'no reload').toBe(true);
  });

  // plan-wsl_support/REQ-22, REQ-23: the saved look is on the root before the first paint, with no other mark before it
  test('after a reload the saved Windows 11 look is on the root from the start, with no current-look mark first', async ({ page }) => {
    await page.goto('/');
    await setLook(page, 'windows11');
    await recordLookMarks(page);
    await page.reload();
    await expectChosenLook(page, 'Windows 11');
    expect(new Set(await lookMarks(page)), 'only the Windows 11 mark, from the head script on').toEqual(new Set(['windows11']));
  });

  // plan-wsl_support/REQ-23: the mark is set before the stylesheets and the app script run
  test('the head script marks the saved look before any stylesheet or module script of the page', async ({ page }) => {
    await chooseLook(page, 'windows11');
    await page.addInitScript(() => {
      const seen: string[] = [];
      (window as unknown as { markAtFirstStyle: string[] }).markAtFirstStyle = seen;
      new MutationObserver((records) => {
        for (const record of records)
          for (const node of record.addedNodes)
            if (node instanceof HTMLLinkElement || node instanceof HTMLStyleElement || (node instanceof HTMLScriptElement && node.type === 'module'))
              seen.push(document.documentElement.getAttribute('data-look') ?? 'none');
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto('/');
    await expect(settingsButton(page)).toBeVisible();
    const seen = await page.evaluate(() => (window as unknown as { markAtFirstStyle: string[] }).markAtFirstStyle);
    expect(seen.length, 'the page has styles or scripts').toBeGreaterThan(0);
    expect(new Set(seen)).toEqual(new Set(['windows11']));
  });

  // LookStore / WebEntry validity rule: only "vexel" and "windows11" are read back
  test('an unknown saved value shows the current look', async ({ page }) => {
    await page.addInitScript((key) => localStorage.setItem(key, 'aero'), LOOK_KEY);
    await recordLookMarks(page);
    await page.goto('/');
    await expectChosenLook(page, 'macOS');
    expect(new Set(await lookMarks(page))).toEqual(new Set(['vexel']));
  });

  // plan-wsl_support/REQ-17: look and theme change apart, and each look has both themes
  test('the theme choice keeps the look and the look choice keeps the theme', async ({ page }) => {
    await page.goto('/');
    await setTheme(page, 'dark');
    await setLook(page, 'windows11');
    expect(await page.locator('html').getAttribute('data-theme')).toBe('dark');

    await setTheme(page, 'light');
    expect(await lookMark(page), 'the theme change keeps the Windows 11 look').toBe('windows11');
    await expectChosenLook(page, 'Windows 11');

    await setLook(page, 'vexel');
    expect(await page.locator('html').getAttribute('data-theme'), 'the look change keeps the light theme').toBe('light');
  });
});

test.describe('Look change with an open session', () => {
  const createdIds: string[] = [];
  let projectsRoot: string;

  test.beforeAll(async () => {
    // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
    projectsRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ai-client-e2e-look-')));
  });

  test.afterEach(async ({ request }) => {
    for (const id of createdIds.splice(0)) await request.post(`/api/sessions/${id}/stop`);
  });

  async function startViaApi(request: APIRequestContext, folder: string): Promise<string> {
    const response = await request.post('/api/sessions', { data: { path: folder } });
    expect(response.status()).toBe(201);
    const { id } = (await response.json()) as { id: string };
    createdIds.push(id);
    return id;
  }

  const visibleRows = (page: Page) =>
    terminalRows(page).evaluate((element) =>
      [...element.children]
        .map((row) => row.textContent?.trim() ?? '')
        .filter(Boolean)
        .join('\n'),
    );

  // plan-wsl_support/REQ-20, REQ-21: same session, same scroll position, session still answers, no reload
  test('a look change keeps the open session, its scroll position and its connection', async ({ page, request }) => {
    const folder = path.join(await mkdtemp(path.join(projectsRoot, 'l-')), 'look');
    await mkdir(folder);
    await startViaApi(request, folder);
    await page.goto('/');
    await entry(page, folder).getByTitle(folder, { exact: true }).click();
    await expect(terminalRows(page)).toContainText(`CWD:${folder}`);
    await page.locator('.xterm-screen').click();
    await expect(terminalInput(page)).toBeFocused();
    await page.keyboard.type('COUNT');
    await page.keyboard.press('Enter');
    await expect(terminalRows(page)).toContainText('COUNT-DONE');

    const screen = (await page.locator('.xterm-screen').boundingBox())!;
    await page.mouse.move(screen.x + screen.width / 2, screen.y + screen.height / 2);
    for (let i = 0; i < 4; i += 1) await page.mouse.wheel(0, -300);
    await expect(terminalRows(page)).not.toContainText('COUNT-DONE');
    await page.evaluate(() => Object.assign(window, { sameDocument: true }));
    const before = await visibleRows(page);

    await setLook(page, 'windows11');
    await page.waitForTimeout(300);
    expect(await visibleRows(page), 'same rows on screen').toBe(before);
    expect(await page.evaluate(() => (window as unknown as { sameDocument?: boolean }).sameDocument), 'no reload').toBe(true);

    await setLook(page, 'vexel');
    await page.waitForTimeout(300);
    expect(await visibleRows(page), 'same rows after switching back').toBe(before);

    await page.locator('.xterm-screen').click();
    await page.keyboard.type('after look');
    await page.keyboard.press('Enter');
    await expect(terminalRows(page), 'the session still answers').toContainText('LINE:after look');
  });

  // plan-wsl_support/REQ-21, REQ-27: the non-modal "Plan Usage" panel stays open across a look change
  test('the open "Plan Usage" panel stays open across a look change', async ({ page }) => {
    await page.route((url) => url.pathname === '/api/plan-usage', (route) => route.fulfill({ status: 200, json: { status: 'unavailable' } }));
    await page.goto('/');
    await topBar(page).getByRole('button', { name: 'Plan Usage', exact: true }).click();
    const panel = page.getByRole('dialog', { name: 'Plan Usage', exact: true });
    await expect(panel).toBeVisible();
    await setLook(page, 'windows11');
    await expect(panel, 'the look change keeps the panel open').toBeVisible();
  });
});

test.describe('Windows 11 look styles', () => {
  // plan-wsl_support/REQ-36, Windows11Look contrast rule: status text tones and the "Interrupt" orange
  for (const theme of ['dark', 'light'] as const)
    test(`windows11 look, ${theme} theme: status text tones reach 4.5:1 on the canvas and the surfaces`, async ({ page }) => {
      await chooseLook(page, 'windows11');
      await page.goto('/');
      await setTheme(page, theme);
      const t = await tokens(page, ['--bg-canvas', '--bg-surface-1', '--bg-surface-2', '--bg-surface-3', '--emerald-400', '--amber-400', '--rose-400', '--zinc-400', '--orange-400']);
      const failures: string[] = [];
      for (const text of ['--emerald-400', '--amber-400', '--rose-400', '--zinc-400'])
        for (const background of ['--bg-canvas', '--bg-surface-1', '--bg-surface-2', '--bg-surface-3']) {
          const ratio = contrast(t[text]!, t[background]!);
          if (ratio < 4.5) failures.push(`${text} ${t[text]} on ${background} ${t[background]}: ${ratio.toFixed(2)}`);
        }
      const orange = contrast(t['--orange-400']!, t['--bg-surface-1']!);
      if (orange < 4.5) failures.push(`--orange-400 on --bg-surface-1: ${orange.toFixed(2)}`);
      expect(failures).toEqual([]);
    });
});

test.describe('Windows-style window buttons in the desktop top bar', () => {
  test.beforeEach(async ({ page }) => {
    await installFakeBridge(page);
  });

  // plan-wsl_support/REQ-28: each glyph shows without hover; REQ-31: Restore while maximized
  test('the glyphs show without the pointer, and "Maximize" becomes "Restore" with another glyph while the window is maximized', async ({ page }) => {
    await chooseLook(page, 'windows11');
    await page.goto('/');
    const { close, minimize, maximize, restore } = windowButtons(topBar(page));
    await expect(close).toBeVisible();
    await page.mouse.move(5, 300);
    for (const button of [minimize, maximize, close]) await expect(button.locator('svg')).toBeVisible();
    const maximizeGlyph = await maximize.locator('svg').innerHTML();
    await emitMaximized(page, true);
    await expect(restore).toBeVisible();
    await expect(maximize).toHaveCount(0);
    expect(await restore.locator('svg').innerHTML()).not.toBe(maximizeGlyph);
    await emitMaximized(page, false);
    await expect(maximize).toBeVisible();
  });

  // plan-wsl_support/REQ-29, REQ-30, REQ-31: the same window actions as the macOS buttons
  test('"Minimize" asks to minimize, "Maximize" and "Restore" to toggle maximize, "Close" to close to the tray', async ({ page }) => {
    await chooseLook(page, 'windows11');
    await page.goto('/');
    const { close, minimize, maximize, restore } = windowButtons(topBar(page));
    await minimize.click();
    await maximize.click();
    await emitMaximized(page, true);
    await restore.click();
    await close.click();
    expect(await windowCalls(page)).toEqual(['minimize', 'toggle-maximize', 'toggle-maximize', 'close']);
  });

  // plan-wsl_support/REQ-28, REQ-34, TopBar: a look change moves the buttons at once
  test('a look change moves the buttons: macOS buttons before the logo in the current look, Windows-style at the right end in the Windows 11 look', async ({ page }) => {
    await page.goto('/');
    const bar = topBar(page);
    const { close, minimize, maximize } = windowButtons(bar);
    await expect(close).toBeVisible();
    const logoX = async () => (await bar.getByText('VX', { exact: true }).boundingBox())!.x;
    const macRed = (await close.boundingBox())!;
    expect(macRed.x + macRed.width).toBeLessThan(await logoX());
    const macOrder = await Promise.all([close, minimize, maximize].map(async (b) => (await b.boundingBox())!.x));
    expect(macOrder[0]).toBeLessThan(macOrder[1]!);
    expect(macOrder[1]).toBeLessThan(macOrder[2]!);

    await setLook(page, 'windows11');
    const windowsClose = (await close.boundingBox())!;
    expect(windowsClose.x + windowsClose.width).toBeCloseTo(page.viewportSize()!.width, 0);
    expect(windowsClose.x).toBeGreaterThan(await logoX());

    await setLook(page, 'vexel');
    const back = (await close.boundingBox())!;
    expect(back.x).toBeCloseTo(macRed.x, 0);
  });

  // plan-wsl_support/REQ-39: Tab reaches the Windows-style buttons, with a visible focus; Enter acts
  test('Tab reaches the three buttons with a visible focus, and Enter acts on each', async ({ page }) => {
    await chooseLook(page, 'windows11');
    await page.goto('/');
    const bar = topBar(page);
    const { close, minimize, maximize } = windowButtons(bar);
    await expect(close).toBeVisible();

    await tabTo(page, minimize);
    expect(await showsFocus(minimize), 'Minimize focus').toBe(true);
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await expect(maximize).toBeFocused();
    expect(await showsFocus(maximize), 'Maximize focus').toBe(true);
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    expect(await showsFocus(close), 'Close focus').toBe(true);
    await page.keyboard.press('Enter');
    expect(await windowCalls(page)).toEqual(['minimize', 'toggle-maximize', 'close']);
  });

  // plan-wsl_support/REQ-32, REQ-33, plan-settings_dialog/REQ-17: an empty drag area at every width in both looks; the buttons are no-drag
  for (const look of ['vexel', 'windows11'] as const)
    for (const width of [1280, 800, 560, 400, 320]) {
      test(`${look} look at ${width} px: the logo and the brand are a drag area, the window buttons are not`, async ({ page }) => {
        await chooseLook(page, look);
        await page.setViewportSize({ width, height: 600 });
        await page.goto('/');
        const bar = topBar(page);
        await expect(bar.getByText('VX', { exact: true })).toBeAttached();
        for (const label of ['VX', 'Vexel']) {
          const box = (await bar.getByText(label, { exact: true }).boundingBox())!;
          const x = box.x + box.width / 2;
          expect(x, `${label} inside the window`).toBeGreaterThan(0);
          expect(x).toBeLessThan(width);
          expect(await regionAt(page, x, box.y + box.height / 2), label).toBe('drag');
        }
        const { close, minimize, maximize } = windowButtons(bar);
        for (const button of [close, minimize, maximize]) expect(await centreRegion(page, button), await button.getAttribute('aria-label') ?? '').toBe('no-drag');
        if (look === 'windows11') {
          const [min, cls] = [(await minimize.boundingBox())!, (await close.boundingBox())!];
          expect(await regionAt(page, min.x + min.width, min.y + min.height / 2), 'between Minimize and Maximize').toBe('no-drag');
          expect(cls.x + cls.width, 'Close ends at the window edge').toBeCloseTo(width, 0);
          // WindowButtons and TopBar: the row never shrinks, has the bar background, and leaves the logo and "Vexel" visible.
          for (const button of [minimize, maximize, close]) expect((await button.boundingBox())!.width, 'never shrinks').toBeCloseTo(46, 0);
          const [rowBackground, barBackground] = [await minimize.evaluate((e) => getComputedStyle(e.parentElement!).backgroundColor), await bar.evaluate((e) => getComputedStyle(e).backgroundColor)];
          expect(rowBackground, 'the row has the top bar background').toBe(barBackground);
          const brand = (await bar.getByText('Vexel', { exact: true }).boundingBox())!;
          expect(brand.x + brand.width, '"Vexel" is not under the buttons').toBeLessThanOrEqual(min.x);
          await expect(bar.getByText('Vexel', { exact: true })).toBeVisible();
        }
      });
    }
});

// plan-wsl_support/REQ-35: no window buttons in a browser, in either look
test('in the browser the top bar shows no window buttons in either look', async ({ page }) => {
  await page.goto('/');
  await expect(topBar(page)).toBeVisible();
  for (const look of ['vexel', 'windows11'] as const) {
    await setLook(page, look);
    for (const name of ['Close', 'Minimize', 'Maximize', 'Restore']) await expect(topBar(page).getByRole('button', { name, exact: true }), `${look}: ${name}`).toHaveCount(0);
  }
});
