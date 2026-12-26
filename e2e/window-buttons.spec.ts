// e2e of plan-mac_title_bar, plan-ui_restyle and plan-golden_gate_dots, in the browser: WindowButtons in the TopBar and on the StartupPage.
// The window focus is played with synthetic `blur` and `focus` events: the real focus of the window needs Electron.
// A fake `window.desktopBridge` records the window requests and plays the maximized state; Electron is checked in e2e/desktop-window.spec.ts.
import { type Locator, type Page, expect, test } from '@playwright/test';
import { startupPageUrl } from '../src/desktop/startup-page.js';
import { chooseInSettings } from './settings';

interface FakeOptions {
  maximized?: boolean;
  answerDelayMs?: number;
  withWindowFunctions?: boolean;
}

const topBar = (page: Page) => page.getByRole('banner');
const newSessionDialog = (page: Page) => page.getByRole('dialog', { name: 'New Claude Code Session' });

async function installFakeBridge(page: Page, options: FakeOptions = {}): Promise<void> {
  await page.addInitScript(({ maximized = false, answerDelayMs = 0, withWindowFunctions = true }: FakeOptions) => {
    const calls: string[] = [];
    let listeners: ((maximized: boolean) => void)[] = [];
    const windowFunctions = {
      closeWindow: () => calls.push('close'),
      minimizeWindow: () => calls.push('minimize'),
      toggleMaximizeWindow: () => calls.push('toggle-maximize'),
      isWindowMaximized: () => new Promise<boolean>((resolve) => setTimeout(() => resolve(maximized), answerDelayMs)),
      onWindowMaximizedChange: (listener: (maximized: boolean) => void) => {
        listeners.push(listener);
        return () => {
          listeners = listeners.filter((other) => other !== listener);
        };
      },
    };
    Object.assign(window, {
      windowCalls: calls,
      emitMaximized: (value: boolean) => listeners.forEach((listener) => listener(value)),
      desktopBridge: { reportOpenSession: () => {}, onOpenSession: () => () => {}, ...(withWindowFunctions ? windowFunctions : {}) },
    });
  }, options);
}

/** The markup of the symbol the button paints, with the pointer over it. */
async function shownSymbol(button: Locator): Promise<string> {
  await button.hover();
  return button.locator('svg:visible').innerHTML();
}

const windowCalls = (page: Page) => page.evaluate(() => (window as unknown as { windowCalls: string[] }).windowCalls);
const emitMaximized = (page: Page, value: boolean) => page.evaluate((v) => (window as unknown as { emitMaximized: (v: boolean) => void }).emitMaximized(v), value);

function windowButtons(scope: Page | Locator) {
  return {
    close: scope.getByRole('button', { name: 'Close', exact: true }),
    minimize: scope.getByRole('button', { name: 'Minimize', exact: true }),
    maximize: scope.getByRole('button', { name: 'Maximize', exact: true }),
    restore: scope.getByRole('button', { name: 'Restore', exact: true }),
  };
}

/** Whether each button paints its symbol: the svg and every ancestor up to the button are displayed, visible and not transparent. */
function symbolsShown(buttons: Locator[]): Promise<boolean[]> {
  return Promise.all(
    buttons.map((button) =>
      button.evaluate((element) =>
        [...element.querySelectorAll('svg')].some((symbol) => {
          for (let node: Element | null = symbol; node !== null; node = node === element ? null : node.parentElement) {
            const s = getComputedStyle(node);
            if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
          }
          const box = symbol.getBoundingClientRect();
          return box.width > 0 && box.height > 0;
        }),
      ),
    ),
  );
}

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

/** Presses Tab until the target has the focus, as a keyboard user does. */
async function tabTo(page: Page, target: Locator): Promise<void> {
  for (let i = 0; i < 30 && !(await target.evaluate((e) => e === document.activeElement)); i += 1) await page.keyboard.press('Tab');
  await expect(target, 'reached with Tab').toBeFocused();
}

async function boxes(buttons: Locator[]) {
  return Promise.all(buttons.map(async (button) => (await button.boundingBox())!));
}

/** Whether the element draws a focus outline. */
const showsOutline = (target: Locator) =>
  target.evaluate((e) => {
    const s = getComputedStyle(e);
    return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0;
  });

/** Contrast ratio of two computed colours, alpha ignored. */
function contrastOf(first: string, second: string): number {
  const lum = (c: string) =>
    (c.match(/[\d.]+/g) ?? [])
      .slice(0, 3)
      .map(Number)
      .map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
      .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
  const [a, b] = [lum(first), lum(second)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

test.describe('WindowButtons in the desktop top bar', () => {
  // REQ-15, REQ-16, REQ-17, REQ-18, WindowButtons "Actions": each button asks its window action, before the logo
  test('red asks to close, yellow to minimize, green to maximize or restore, left to right before the logo', async ({ page }) => {
    await installFakeBridge(page);
    await page.goto('/');
    const { close, minimize, maximize } = windowButtons(topBar(page));
    await expect(close).toBeVisible();
    const places = (await boxes([close, minimize, maximize, topBar(page).getByText('VX', { exact: true })])).map((box) => box.x);
    expect(places).toEqual([...places].sort((a, b) => a - b));
    await close.click();
    await minimize.click();
    await maximize.click();
    expect(await windowCalls(page)).toEqual(['close', 'minimize', 'toggle-maximize']);
  });

  // REQ-21, REQ-27, useWindowMaximized: the green button follows the maximized state, by name and symbol
  test('the green button is "Restore" with another symbol while the window is maximized, and follows each change', async ({ page }) => {
    await installFakeBridge(page, { maximized: true });
    await page.goto('/');
    const { maximize, restore } = windowButtons(topBar(page));
    await expect(restore).toBeVisible();
    await expect(maximize).toHaveCount(0);
    const restoreSymbol = await shownSymbol(restore);

    await emitMaximized(page, false);
    await expect(maximize).toBeVisible();
    await expect(restore).toHaveCount(0);
    expect(await shownSymbol(maximize), 'maximize and restore symbols differ').not.toBe(restoreSymbol);

    await emitMaximized(page, true);
    await expect(restore).toBeVisible();
    await restore.click();
    expect(await windowCalls(page)).toEqual(['toggle-maximize']);
  });

  // useWindowMaximized: a change that arrives before the answer of the state question wins over it
  test('a maximized change that arrives before the late state answer wins', async ({ page }) => {
    await installFakeBridge(page, { maximized: false, answerDelayMs: 1500 });
    await page.goto('/');
    const { maximize, restore } = windowButtons(topBar(page));
    await expect(maximize).toBeVisible();
    await emitMaximized(page, true);
    await expect(restore).toBeVisible();
    await page.waitForTimeout(2000);
    await expect(restore).toBeVisible();
  });

  // REQ-19, REQ-20, WindowButtons "Shows": all three symbols with the pointer over the group, gaps included; only colours otherwise
  test('the pointer over any button or gap of the group shows all three symbols; away from it, or with keyboard focus, none', async ({ page }) => {
    await installFakeBridge(page);
    await page.goto('/');
    const { close, minimize, maximize } = windowButtons(topBar(page));
    const all = [close, minimize, maximize];
    await expect(close).toBeVisible();
    await page.mouse.move(600, 400);
    await expect.poll(() => symbolsShown(all), { message: 'pointer away' }).toEqual([false, false, false]);

    await minimize.hover();
    await expect.poll(() => symbolsShown(all), { message: 'pointer over yellow' }).toEqual([true, true, true]);

    const [red, yellow] = await boxes([close, minimize]);
    await page.mouse.move(600, 400);
    await expect.poll(() => symbolsShown(all)).toEqual([false, false, false]);
    await page.mouse.move(red!.x + red!.width + (yellow!.x - red!.x - red!.width) / 2, red!.y + red!.height / 2);
    await expect.poll(() => symbolsShown(all), { message: 'pointer over the gap red-yellow' }).toEqual([true, true, true]);

    await page.mouse.move(600, 400);
    await tabTo(page, close);
    await page.waitForTimeout(300);
    expect(await symbolsShown(all), 'keyboard focus does not show the symbols').toEqual([false, false, false]);
  });

  // plan-golden_gate_dots/REQ-5, REQ-9: the symbols and the dots stay readable in every theme
  test('the symbols keep 3:1 on their fill, and the dots stand out from the bar, in Dark, Light and Dark Blue', async ({ page }) => {
    await installFakeBridge(page);
    await page.goto('/');
    const { close, minimize, maximize } = windowButtons(topBar(page));
    await expect(close).toBeVisible();
    for (const theme of ['Dark', 'Light', 'Dark Blue'] as const) {
      if (theme !== 'Dark') await chooseInSettings(page, theme);
      const bar = await topBar(page).evaluate((e) => getComputedStyle(e).backgroundColor);
      for (const button of [close, minimize, maximize]) {
        const { fill, rim, symbol } = await button.evaluate((e) => {
          const s = getComputedStyle(e);
          return { fill: s.backgroundColor, rim: s.boxShadow.match(/rgba?\([^)]*\)/)?.[0] ?? '', symbol: getComputedStyle(e.querySelector('svg')!).color };
        });
        expect(contrastOf(symbol, fill), `${theme}: symbol ${symbol} on ${fill}`).toBeGreaterThanOrEqual(3);
        const edge = Math.max(contrastOf(fill, bar), contrastOf(rim, bar));
        expect(edge, `${theme}: ${fill} with rim ${rim} on the bar ${bar}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  // REQ-28, WindowButtons "Keyboard": real buttons in the Tab order, with a visible focus, Enter and Space act
  test('Tab reaches the three buttons with a visible focus; Enter and Space act; a click keeps the focus where it was', async ({ page }) => {
    await installFakeBridge(page);
    await page.goto('/');
    const bar = topBar(page);
    const { close, minimize, maximize } = windowButtons(bar);
    await expect(close).toBeVisible();

    await tabTo(page, close);
    await page.keyboard.press('Tab');
    await expect(minimize).toBeFocused();
    expect(await showsOutline(minimize), 'a visible focus ring').toBe(true);
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await expect(maximize).toBeFocused();
    await page.keyboard.press('Space');
    expect(await windowCalls(page)).toEqual(['minimize', 'toggle-maximize']);

    const planUsage = bar.getByRole('button', { name: 'Plan Usage', exact: true });
    await tabTo(page, planUsage);
    await close.click();
    await expect(planUsage, 'the click left the focus on "Plan Usage"').toBeFocused();
  });

  // WindowButtons rule: the group, gaps included, is never a drag area
  test('the buttons and the gaps between them are outside the drag area', async ({ page }) => {
    await installFakeBridge(page);
    await page.goto('/');
    const { close, minimize, maximize } = windowButtons(topBar(page));
    await expect(close).toBeVisible();
    const [red, yellow, green] = await boxes([close, minimize, maximize]);
    const y = red!.y + red!.height / 2;
    const points = [
      red!.x + red!.width / 2,
      (red!.x + red!.width + yellow!.x) / 2,
      yellow!.x + yellow!.width / 2,
      (yellow!.x + yellow!.width + green!.x) / 2,
      green!.x + green!.width / 2,
    ];
    for (const x of points) expect(await regionAt(page, x, y), `at ${x}`).toBe('no-drag');
  });

  // REQ-24, WindowButtons and Dialog rules: above the backdrop and clickable; the dialog keeps the focus and its Tab order
  test('with the new-session dialog open the green button is on top and works, the dialog stays open with the focus, and Tab never reaches the buttons', async ({ page }) => {
    await installFakeBridge(page);
    await page.goto('/');
    const { close, minimize, maximize } = windowButtons(topBar(page));
    await page.getByRole('navigation', { name: 'Main Navigation' }).getByRole('button', { name: 'New Claude Code Session', exact: true }).click();
    const dialog = newSessionDialog(page);
    await expect(dialog).toBeVisible();

    for (const button of [close, minimize, maximize]) {
      const box = (await button.boundingBox())!;
      const onTop = await button.evaluate((e, [x, y]) => e.contains(document.elementFromPoint(x!, y!)), [box.x + box.width / 2, box.y + box.height / 2]);
      expect(onTop, `${await button.getAttribute('aria-label')} is above the backdrop`).toBe(true);
    }

    await maximize.click();
    expect(await windowCalls(page)).toEqual(['toggle-maximize']);
    await expect(dialog).toBeVisible();
    expect(await dialog.evaluate((e) => e.contains(document.activeElement)), 'the focus stays in the dialog').toBe(true);

    for (let i = 0; i < 15; i += 1) {
      await page.keyboard.press('Tab');
      expect(await dialog.evaluate((e) => e.contains(document.activeElement)), `Tab ${i + 1} stays in the dialog`).toBe(true);
    }
  });
});

interface Surface {
  name: string;
  /** Opens the surface with the fake bridge and returns its window buttons. */
  open: (page: Page, options?: FakeOptions) => Promise<ReturnType<typeof windowButtons>>;
}

const surfaces: Surface[] = [
  {
    name: 'top bar',
    open: async (page, options) => {
      await installFakeBridge(page, options);
      await page.goto('/');
      return windowButtons(topBar(page));
    },
  },
  ...[{ kind: 'loading' as const }, { kind: 'error' as const, outputLines: ['first line'] }].map((state) => ({
    name: `StartupPage, ${state.kind} state`,
    open: async (page: Page, options?: FakeOptions) => {
      await installFakeBridge(page, options);
      await page.goto(startupPageUrl(state));
      return windowButtons(page);
    },
  })),
];

const blurWindow = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('blur')));
const focusWindow = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('focus')));

/** How many different fills the dots have: one in an inactive window, three in an active one. */
const fillCount = async (buttons: Locator[]) =>
  new Set(await Promise.all(buttons.map((button) => button.evaluate((element) => getComputedStyle(element).backgroundColor)))).size;

for (const surface of surfaces) {
  test.describe(`Window buttons and the pointer or the window focus, ${surface.name}`, () => {
    // plan-golden_gate_dots/REQ-33, REQ-34: a press that leaves the dot before release runs no action
    test('a press that leaves the button before release asks nothing', async ({ page }) => {
      const { close, minimize, maximize } = await surface.open(page);
      for (const button of [close, minimize, maximize]) {
        await button.hover();
        await page.mouse.down();
        await page.mouse.move(600, 400);
        await page.mouse.up();
      }
      expect(await windowCalls(page)).toEqual([]);
    });

    // plan-golden_gate_dots/REQ-16, REQ-17, REQ-18, REQ-20: grey while the window is inactive, colours and symbols under the pointer
    test('an inactive window shows the buttons with no colour, until the pointer or the window focus comes back', async ({ page }) => {
      const { close, minimize, maximize } = await surface.open(page);
      const all = [close, minimize, maximize];
      await expect(close).toBeVisible();
      await page.mouse.move(600, 400);
      await expect.poll(() => fillCount(all), { message: 'active window' }).toBe(3);

      await blurWindow(page);
      await expect.poll(() => fillCount(all), { message: 'inactive window' }).toBe(1);
      await minimize.hover();
      await expect.poll(() => fillCount(all), { message: 'inactive, pointer over the group' }).toBe(3);
      await expect.poll(() => symbolsShown(all), { message: 'inactive, pointer over the group' }).toEqual([true, true, true]);
      await page.mouse.move(600, 400);
      await expect.poll(() => fillCount(all), { message: 'inactive, pointer away' }).toBe(1);

      await focusWindow(page);
      await expect.poll(() => fillCount(all), { message: 'active again' }).toBe(3);
    });

    // plan-golden_gate_dots/REQ-16, REQ-20: `document.hasFocus()` false at load
    test('a page that loads without the window focus starts as inactive', async ({ page }) => {
      await page.addInitScript(() => {
        Document.prototype.hasFocus = () => false;
      });
      const { close, minimize, maximize } = await surface.open(page);
      const all = [close, minimize, maximize];
      await expect(close).toBeVisible();
      await page.mouse.move(600, 400);
      await expect.poll(() => fillCount(all)).toBe(1);
      await focusWindow(page);
      await expect.poll(() => fillCount(all)).toBe(3);
    });
  });
}

// WindowButtons rule: in the Windows 11 look the window focus changes nothing
test('in the Windows 11 look a window blur leaves the caption buttons as they are', async ({ page }) => {
  await installFakeBridge(page);
  await page.goto('/');
  await chooseInSettings(page, 'Windows 11');
  await expect(page.locator('html')).toHaveAttribute('data-look', 'windows11');
  const { close, minimize, maximize } = windowButtons(topBar(page));
  const all = [close, minimize, maximize];
  await expect(close).toBeVisible();
  await page.mouse.move(600, 400);
  const look = () => Promise.all(all.map((b) => b.evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e.querySelector('svg')!).color])));
  const focused = await look();
  await blurWindow(page);
  await page.waitForTimeout(400);
  expect(await look(), 'the same look after a window blur').toEqual(focused);
});

// useDesktopBridge contract: a bridge without the window functions leaves the buttons inert, never broken
test('with a desktop bridge that has no window functions the buttons show "Maximize" and a click raises no error', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await installFakeBridge(page, { withWindowFunctions: false });
  await page.goto('/');
  const { close, minimize, maximize } = windowButtons(topBar(page));
  for (const button of [close, minimize, maximize]) {
    await expect(button).toBeVisible();
    await button.click();
  }
  expect(errors).toEqual([]);
});

// REQ-25, TopBar "Browser": no window buttons
test('in the browser the top bar has no window buttons', async ({ page }) => {
  await page.goto('/');
  const bar = topBar(page);
  await expect(bar).toBeVisible();
  for (const name of ['Close', 'Minimize', 'Maximize', 'Restore']) await expect(bar.getByRole('button', { name, exact: true })).toHaveCount(0);
});

test.describe('WindowButtons on the StartupPage', () => {
  const states = [{ kind: 'loading' as const }, { kind: 'error' as const, outputLines: ['first line', 'Backend exited with code 1.'] }];

  for (const state of states) {
    // REQ-23, plan-ui_restyle/REQ-36, REQ-37, StartupPage "Shows" and "Actions"
    test(`${state.kind} state: the three buttons are outside the drag area, and act`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await installFakeBridge(page);
      await page.goto(startupPageUrl(state));
      const { close, minimize, maximize } = windowButtons(page);
      await expect(close).toBeVisible();
      const [red, yellow, green] = await boxes([close, minimize, maximize]);
      const y = red!.y + red!.height / 2;
      const middle = (box: { x: number; width: number }) => box.x + box.width / 2;
      for (const x of [middle(red!), (red!.x + red!.width + yellow!.x) / 2, middle(yellow!), (yellow!.x + yellow!.width + green!.x) / 2, middle(green!)]) {
        expect(await regionAt(page, x, y), `at ${x}`).toBe('no-drag');
      }
      expect(await regionAt(page, green!.x + 40, y), 'the bar right of the buttons').toBe('drag');

      await close.click();
      await minimize.click();
      await maximize.click();
      expect(await windowCalls(page)).toEqual(['close', 'minimize', 'toggle-maximize']);
      expect(errors).toEqual([]);
    });
  }

  // REQ-21, REQ-23, StartupPage "Actions": the green button asks the state at load and follows its changes
  test('the green button is "Restore" when the window is maximized at load and follows each change', async ({ page }) => {
    await installFakeBridge(page, { maximized: true });
    await page.goto(startupPageUrl({ kind: 'loading' }));
    const { maximize, restore } = windowButtons(page);
    await expect(restore).toBeVisible();
    const restoreSymbol = await shownSymbol(restore);
    await emitMaximized(page, false);
    await expect(maximize).toBeVisible();
    await expect(restore).toHaveCount(0);
    expect(await shownSymbol(maximize), 'maximize and restore symbols differ').not.toBe(restoreSymbol);
    await emitMaximized(page, true);
    await expect(restore).toBeVisible();
  });

  // REQ-19, REQ-20, StartupPage "Shows": same hover rule as the WindowButtons
  test('the pointer over the group shows the three symbols; away from it, only the colours', async ({ page }) => {
    await installFakeBridge(page);
    await page.goto(startupPageUrl({ kind: 'loading' }));
    const { close, minimize, maximize } = windowButtons(page);
    const all = [close, minimize, maximize];
    await page.mouse.move(600, 400);
    await expect.poll(() => symbolsShown(all)).toEqual([false, false, false]);
    await maximize.hover();
    await expect.poll(() => symbolsShown(all)).toEqual([true, true, true]);
  });

  // REQ-28, StartupPage "Shows"
  test('keyboard focus on a button is visible', async ({ page }) => {
    await installFakeBridge(page);
    await page.goto(startupPageUrl({ kind: 'loading' }));
    const { close } = windowButtons(page);
    await expect(close).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    expect(await showsOutline(close)).toBe(true);
  });

  // StartupPage "Actions": with no bridge the buttons show and do nothing
  test('with no desktop bridge the buttons show and a click raises no error', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(startupPageUrl({ kind: 'loading' }));
    const { close, minimize, maximize } = windowButtons(page);
    for (const button of [close, minimize, maximize]) {
      await expect(button).toBeVisible();
      await button.click();
    }
    // plan-golden_gate_dots/REQ-20: the window focus is followed with no bridge too.
    await page.mouse.move(600, 400);
    await blurWindow(page);
    await expect.poll(() => fillCount([close, minimize, maximize])).toBe(1);
    expect(errors).toEqual([]);
  });
});
