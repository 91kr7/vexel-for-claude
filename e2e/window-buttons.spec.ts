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

// plan-golden_gate_dots, ThemeTokens: fill, border and symbol shade of each dot, the same in every theme.
const RED = 'rgb(250, 110, 100)'; // #fa6e64
const YELLOW = 'rgb(249, 187, 44)'; // #f9bb2c
const GREEN = 'rgb(98, 204, 50)'; // #62cc32
const BORDERS = ['rgb(196, 36, 27)', 'rgb(176, 105, 10)', 'rgb(35, 128, 10)']; // #c4241b, #b0690a, #23800a
const SYMBOLS = ['rgb(154, 0, 0)', 'rgb(176, 63, 0)', 'rgb(42, 106, 0)']; // #9a0000, #b03f00, #2a6a00
// plan-golden_gate_dots, ThemeTokens: rest glow and press highlight shades of each dot, the same in every theme.
const GLOWS = ['rgb(252, 163, 154)', 'rgb(253, 216, 98)', 'rgb(160, 226, 122)']; // #fca39a, #fdd862, #a0e27a
const RIMS = ['rgb(228, 85, 74)', 'rgb(234, 162, 28)', 'rgb(76, 181, 34)']; // #e4554a, #eaa21c, #4cb522
const PRESSED = ['rgb(255, 156, 144)', 'rgb(253, 248, 67)', 'rgb(142, 234, 92)']; // #ff9c90, #fdf843, #8eea5c
const PRESSED_GLOWS = ['rgb(255, 196, 188)', 'rgb(253, 253, 120)', 'rgb(194, 247, 158)']; // #ffc4bc, #fdfd78, #c2f79e
const HALOS = ['rgba(255, 120, 110, 0.55)', 'rgba(250, 230, 60, 0.6)', 'rgba(120, 220, 80, 0.55)'];
const SYMBOLS_PRESSED = ['rgb(212, 0, 0)', 'rgb(255, 83, 0)', 'rgb(31, 153, 0)']; // #d40000, #ff5300, #1f9900
const REST_SHADOW = 'rgba(0, 0, 0, 0.18) 0px 1px 1.5px 0px'; // 0 1px 1.5px --window-shadow
// plan-golden_gate_dots, ThemeTokens: fill and border of the grey dots of an inactive window, by theme.
const GREY_DARK = { fill: 'rgb(84, 84, 89)', border: 'rgb(64, 64, 69)' }; // #545459, #404045 (Dark and Dark Blue)
const GREY_LIGHT = { fill: 'rgb(212, 212, 212)', border: 'rgb(180, 180, 180)' }; // #d4d4d4, #b4b4b4 (Light and StartupPage)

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

/** The look shared by the TopBar and the StartupPage: three 14 px circles, 9 px apart, red, yellow, green, left to right. */
async function expectMacLook(buttons: Locator[], colours = [RED, YELLOW, GREEN]): Promise<void> {
  const [close, minimize, maximize] = await boxes(buttons);
  for (const box of [close!, minimize!, maximize!]) {
    expect(box.width).toBeCloseTo(14, 0);
    expect(box.height).toBeCloseTo(14, 0);
  }
  expect(minimize!.x - (close!.x + close!.width), 'gap red-yellow').toBeCloseTo(9, 0);
  expect(maximize!.x - (minimize!.x + minimize!.width), 'gap yellow-green').toBeCloseTo(9, 0);
  expect(Math.abs(close!.y - maximize!.y), 'one row').toBeLessThan(1);
  const looks = await Promise.all(buttons.map((b) => b.evaluate((e) => ({ background: getComputedStyle(e).backgroundColor, radius: getComputedStyle(e).borderRadius }))));
  expect(looks.map((look) => look.background)).toEqual(colours);
  for (const look of looks) expect(['50%', '6px', '9999px', '999px', '100%']).toContain(look.radius);
}

/** Symbol colour of each button, and its lowest contrast ratio on the fill and on the glow shade (first stop of the rest glow). */
function symbolContrasts(buttons: Locator[]): Promise<{ fill: string; symbol: string; ratio: number }[]> {
  return Promise.all(
    buttons.map((button) =>
      button.evaluate((element) => {
        const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
        const over = (top: number[], alpha: number, base: number[]) => base.map((v, i) => top[i]! * alpha + v * (1 - alpha));
        const fill = getComputedStyle(element).backgroundColor;
        const glow = getComputedStyle(element).backgroundImage.match(/rgba?\([^)]*\)/)?.[0] ?? fill;
        const symbol = getComputedStyle(element.querySelector('svg')!).color;
        const [fr, fg, fb] = parse(fill);
        const [gr, gg, gb] = parse(glow);
        const [sr, sg, sb, sa = 1] = parse(symbol);
        const lum = ([r, g, b]: number[]) =>
          [r!, g!, b!].map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
        const contrast = (x: number[], y: number[]) => {
          const [a, b] = [lum(x), lum(y)];
          return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        };
        const ratio = Math.min(
          ...[[fr!, fg!, fb!], [gr!, gg!, gb!]].map((base) => contrast(base, over([sr!, sg!, sb!], sa, base))),
        );
        return { fill, symbol, ratio };
      }),
    ),
  );
}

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

/**
 * The shape the symbol of the button paints on its 8 × 8 grid: a cross, a minus, two triangles that point out or in, or other.
 * A pair of right triangles on a diagonal is narrow at its right angle: "out" when that end is the far one from the centre.
 */
function glyphShape(button: Locator): Promise<string> {
  return button.evaluate((element) => {
    const displayed = [...element.querySelectorAll('svg')].filter((svg) => svg.getBoundingClientRect().width > 0);
    if (displayed.length !== 1) return `${displayed.length} symbols`;
    const svg = displayed[0]!;
    const shapes = [...svg.querySelectorAll<SVGGeometryElement>('path, line, polygon, polyline, rect, circle')];
    const painted = (x: number, y: number) =>
      shapes.some((shape) => {
        const s = getComputedStyle(shape);
        const point = new DOMPoint(x, y);
        return (s.fill !== 'none' && shape.isPointInFill(point)) || (s.stroke !== 'none' && shape.isPointInStroke(point));
      });
    const all = (points: number[][]) => points.every(([x, y]) => painted(x!, y!));
    const none = (points: number[][]) => points.every(([x, y]) => !painted(x!, y!));
    if (all([[4, 4], [1.5, 1.5], [6.5, 6.5], [1.5, 6.5], [6.5, 1.5]]) && none([[4, 1.2], [1.2, 4], [4, 6.8], [6.8, 4]])) return 'cross';
    if (all([[4, 4], [1.5, 4], [6.5, 4]]) && none([[4, 2], [4, 6], [1.5, 1.5], [6.5, 6.5], [1.5, 6.5], [6.5, 1.5]])) return 'minus';
    const samples: number[][] = [];
    for (let x = 0.125; x < 8; x += 0.25) for (let y = 0.125; y < 8; y += 0.25) if (painted(x, y)) samples.push([x - 4, y - 4]);
    if (samples.length === 0) return 'other';
    const sign = samples.reduce((sum, [x, y]) => sum + x! * y!, 0) >= 0 ? 1 : -1;
    const side = samples.map(([x, y]) => x! + sign * y!);
    if (!side.some((v) => v < 0) || !side.some((v) => v > 0)) return 'other';
    const along = side.map((v) => Math.abs(v) / Math.SQRT2);
    const [min, max] = [Math.min(...along), Math.max(...along)];
    const mean = along.reduce((sum, t) => sum + t, 0) / along.length;
    if (mean - min > 1.5 * (max - mean)) return 'in';
    if (max - mean > 1.5 * (mean - min)) return 'out';
    return 'other';
  });
}

test.describe('WindowButtons in the desktop top bar', () => {
  // REQ-15, REQ-27, WindowButtons "Shows": red, yellow, green circles at the left end of the bar, before the logo
  test('the bar starts with "Close", "Minimize" and "Maximize": red, yellow, green 14 px circles 9 px apart, before the logo', async ({ page }) => {
    await installFakeBridge(page);
    await page.goto('/');
    const { close, minimize, maximize } = windowButtons(topBar(page));
    await expect(close).toBeVisible();
    await expectMacLook([close, minimize, maximize]);
    const logo = (await topBar(page).getByText('VX', { exact: true }).boundingBox())!;
    const green = (await maximize.boundingBox())!;
    expect(green.x + green.width, 'the buttons come before the logo').toBeLessThanOrEqual(logo.x);
    const left = (await close.boundingBox())!.x;
    const controlsLeft = await topBar(page).locator('button, a, input, [role="button"]').evaluateAll((all) => all.map((e) => e.getBoundingClientRect().x));
    expect(Math.min(...controlsLeft), 'no control left of the red button').toBe(left);
  });

  // REQ-16, REQ-17, REQ-18, WindowButtons "Actions": each button asks its window action
  test('red asks to close, yellow to minimize, green to maximize or restore', async ({ page }) => {
    await installFakeBridge(page);
    await page.goto('/');
    const { close, minimize, maximize } = windowButtons(topBar(page));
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

  // REQ-22, REQ-26, plan-golden_gate_dots/REQ-5, REQ-9, WindowButtons and ThemeTokens rules: one set of shades in every theme, readable on each fill and on the bar
  test('fill and symbol shades are the same in Dark, Light and Dark Blue; the symbols keep 3:1 on each fill and the dots stand out from the bar', async ({ page }) => {
    await installFakeBridge(page);
    await page.goto('/');
    const { close, minimize, maximize } = windowButtons(topBar(page));
    const all = [close, minimize, maximize];
    await expect(close).toBeVisible();
    const byTheme: Record<string, Awaited<ReturnType<typeof symbolContrasts>>> = {};
    for (const [theme, attribute] of [['Dark', 'dark'], ['Light', 'light'], ['Dark Blue', 'dark-blue']] as const) {
      if (theme !== 'Dark') await chooseInSettings(page, theme);
      await expect(page.locator('html')).toHaveAttribute('data-theme', attribute);
      byTheme[theme] = await symbolContrasts(all);
      const bar = await topBar(page).evaluate((e) => getComputedStyle(e).backgroundColor);
      const looks = await Promise.all(all.map((b) => b.evaluate((e) => ({ fill: getComputedStyle(e).backgroundColor, border: getComputedStyle(e).borderTopColor }))));
      // ThemeTokens rule: Light → each border reaches 3:1 on the bar; Dark and Dark Blue → each fill reaches 6:1 on it.
      for (const { fill, border } of looks) {
        if (theme === 'Light') expect(contrastOf(border, bar), `${theme}: border ${border} on the bar ${bar}`).toBeGreaterThanOrEqual(3);
        else expect(contrastOf(fill, bar), `${theme}: fill ${fill} on the bar ${bar}`).toBeGreaterThanOrEqual(6);
      }
    }
    const dark = byTheme['Dark']!;
    expect(dark.map((d) => d.fill)).toEqual([RED, YELLOW, GREEN]);
    expect(dark.map((d) => d.symbol)).toEqual(SYMBOLS);
    expect(byTheme['Light']).toEqual(dark);
    expect(byTheme['Dark Blue']).toEqual(dark);
    for (const { fill, ratio } of dark) expect(ratio, `symbol contrast on ${fill} and on its glow shade`).toBeGreaterThanOrEqual(3);
  });

  // REQ-28, WindowButtons "Keyboard": real buttons in the Tab order, with the focus ring of the bar, Enter and Space act
  test('Tab reaches the three buttons with the focus ring of the page, as "Plan Usage" has; Enter and Space act; a click keeps the focus where it was', async ({ page }) => {
    await installFakeBridge(page);
    await page.goto('/');
    const bar = topBar(page);
    const { close, minimize, maximize } = windowButtons(bar);
    await expect(close).toBeVisible();
    const ring = (locator: Locator) =>
      locator.evaluate((e) => {
        const s = getComputedStyle(e);
        return { outline: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`, offset: s.outlineOffset, shadow: s.boxShadow };
      });

    await tabTo(page, close);
    await page.keyboard.press('Tab');
    await expect(minimize).toBeFocused();
    const minimizeRing = await ring(minimize);
    expect(minimizeRing.outline === 'none 0px rgb(0, 0, 0)' && minimizeRing.shadow === 'none', 'a visible focus ring').toBe(false);
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await expect(maximize).toBeFocused();
    await page.keyboard.press('Space');
    expect(await windowCalls(page)).toEqual(['minimize', 'toggle-maximize']);

    const planUsage = bar.getByRole('button', { name: 'Plan Usage', exact: true });
    await tabTo(page, planUsage);
    const planUsageRing = await ring(planUsage);
    expect(minimizeRing.outline, 'same ring as "Plan Usage"').toBe(planUsageRing.outline);
    // WindowButtons: the page ring, 2 px away (WebEntry); only Plan Usage draws it inside its edge (PlanUsageButton)
    expect(minimizeRing.offset).toBe('2px');
    expect(planUsageRing.offset).toBe('-2px');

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

/**
 * The border widths that the rest-state `.window-button` rules matching the element declare. Chromium computes any
 * border under 1 px as 1px, so only the declared value tells 0.5 px apart. The widths are in px. A shorthand with var() leaves the
 * longhands empty in the CSSOM: its width is read from the shorthand text.
 */
function declaredBorderWidths(button: Locator): Promise<number[]> {
  return button.evaluate((element) => {
    const widths: number[] = [];
    const visit = (rules: CSSRuleList) => {
      for (const rule of rules) {
        if (rule instanceof CSSStyleRule) {
          if (!element.matches(rule.selectorText) || !rule.selectorText.includes('window-button') || rule.selectorText.includes(':')) continue;
          const width = rule.style.borderTopWidth || rule.style.getPropertyValue('border').match(/(?:^|\s)(\d*\.?\d+px|0)(?=\s|$)/)?.[1];
          if (width) widths.push(parseFloat(width));
        } else if ('cssRules' in rule) visit((rule as CSSGroupingRule).cssRules);
      }
    };
    for (const sheet of document.styleSheets) visit(sheet.cssRules);
    return widths;
  });
}

const buttonLook = (button: Locator) =>
  button.evaluate((e) => {
    const s = getComputedStyle(e);
    return {
      background: s.backgroundColor,
      image: s.backgroundImage,
      border: `${s.borderTopStyle} ${s.borderTopColor}`,
      borders: [s.borderRightColor, s.borderBottomColor, s.borderLeftColor].map((c, i) => `${[s.borderRightStyle, s.borderBottomStyle, s.borderLeftStyle][i]} ${c}`),
      borderWidths: [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth],
      filter: s.filter,
      shadow: s.boxShadow,
      transitionProperty: s.transitionProperty,
      transitionDuration: s.transitionDuration,
    };
  });

/** The duration of each transitioned property, as the browser pairs the two lists. */
function transitionDurations(look: { transitionProperty: string; transitionDuration: string }): Record<string, string> {
  const properties = look.transitionProperty.split(',').map((p) => p.trim());
  const durations = look.transitionDuration.split(',').map((d) => d.trim());
  return Object.fromEntries(properties.map((p, i) => [p, durations[i % durations.length]!]));
}

/** Relative luminance of a computed colour, alpha ignored. */
function luminance(colour: string): number {
  return (colour.match(/[\d.]+/g) ?? [])
    .slice(0, 3)
    .map(Number)
    .map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
}

/** The centre and the colour stops of a computed radial gradient, or null when the image is not one. */
function radialGradient(image: string): { at: string; stops: { colour: string; position: string }[] } | null {
  const match = image.match(/^radial-gradient\((?:circle )?at ([^,]+), (.*)\)$/);
  if (!match) return null;
  const stops = [...match[2]!.matchAll(/(rgba?\([^)]*\))(?: ([\d.]+%))?/g)].map((m) => ({ colour: m[1]!, position: m[2] ?? '' }));
  return { at: match[1]!.trim(), stops };
}

/**
 * plan-golden_gate_dots/REQ-25, REQ-26, WindowButtons "at rest": the rest glow of dot `i`, a radial gradient centred at the bottom
 * centre from the light glow shade, to the fill at 55 %, to the darker rim; and the faint shadow below.
 */
function expectRestGlow(look: { background: string; image: string; shadow: string }, i: number, label: string): void {
  const gradient = radialGradient(look.image);
  expect(gradient, `${label}: one radial gradient, got ${look.image}`).not.toBeNull();
  expect(gradient!.at, `${label}: centred at the bottom centre`).toBe('50% 80%');
  expect(gradient!.stops.map((s) => s.colour), `${label}: glow, fill, rim`).toEqual([GLOWS[i], look.background, RIMS[i]]);
  expect(gradient!.stops[1]!.position, `${label}: the fill at 55 %`).toBe('55%');
  expect(luminance(GLOWS[i]!), `${label}: the centre is lighter than the fill`).toBeGreaterThan(luminance(look.background));
  expect(luminance(RIMS[i]!), `${label}: the rim is darker than the fill`).toBeLessThan(luminance(look.background));
  expect(look.shadow, `${label}: a faint soft shadow below`).toBe(REST_SHADOW);
}

/** The colour of the symbol each button displays (the StartupPage keeps the other green symbol out of the layout). */
const symbolColours = (buttons: Locator[]) =>
  Promise.all(buttons.map((b) => b.evaluate((e) => [...e.querySelectorAll('svg')].filter((svg) => svg.getBoundingClientRect().width > 0).map((svg) => getComputedStyle(svg).color).join(' '))));

/** The press highlight state: the button (transform, symbol, stacking, transitions) and its `::before` layer (fill, halo, opacity, transition). */
const pressLook = (button: Locator) =>
  button.evaluate((e) => {
    const s = getComputedStyle(e);
    const layer = getComputedStyle(e, '::before');
    const svg = [...e.querySelectorAll('svg')].find((symbol) => symbol.getBoundingClientRect().width > 0);
    return {
      transform: s.transform,
      zIndex: s.zIndex,
      filter: s.filter,
      symbol: svg ? getComputedStyle(svg).color : '',
      transitionProperty: s.transitionProperty,
      transitionDuration: s.transitionDuration,
      layerOpacity: layer.opacity,
      layerImage: layer.backgroundImage,
      layerShadow: layer.boxShadow,
      layerTransitionProperty: layer.transitionProperty,
      layerTransitionDuration: layer.transitionDuration,
    };
  });

/** Transition durations of the button transform and symbol colour, and of the opacity of its `::before` layer. */
function fades(look: Awaited<ReturnType<typeof pressLook>>): { transform: string; color: string; layerOpacity: string } {
  const button = transitionDurations(look);
  const layer = transitionDurations({ transitionProperty: look.layerTransitionProperty, transitionDuration: look.layerTransitionDuration });
  return { transform: button['transform'] ?? '', color: button['color'] ?? '', layerOpacity: layer['opacity'] ?? '' };
}

/** The vividness of a computed colour: its chroma, the spread of its channels. */
function chroma(colour: string): number {
  const [r, g, b] = (colour.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
  return Math.max(r!, g!, b!) - Math.min(r!, g!, b!);
}

/** The distance in degrees between the hues of two computed colours. */
function hueDistance(first: string, second: string): number {
  const hue = (colour: string) => {
    const [r, g, b] = (colour.match(/[\d.]+/g) ?? []).slice(0, 3).map((v) => Number(v) / 255);
    const [max, min] = [Math.max(r!, g!, b!), Math.min(r!, g!, b!)];
    const d = max - min;
    const h = max === r ? ((g! - b!) / d) % 6 : max === g ? (b! - r!) / d + 2 : (r! - g!) / d + 4;
    return (h * 60 + 360) % 360;
  };
  const delta = Math.abs(hue(first) - hue(second));
  return Math.min(delta, 360 - delta);
}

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

// plan-golden_gate_dots, batches golden-gate-look and alignment: the dots of the top bar (REQ-1 to REQ-9, rest glow and press highlight REQ-25 to REQ-33)
// and the same dots on the StartupPage (REQ-11, REQ-34)
for (const surface of surfaces) {
  test.describe(`Golden Gate dots, ${surface.name}`, () => {
    // REQ-1, REQ-3, REQ-11, REQ-25, REQ-26, REQ-34: fill, 0.5 px border in the darker shade, rest glow and shadow below, in every theme; no symbol or filter at rest
    test('at rest each dot has its fill, a 0.5 px border in its darker shade, the rest glow with its darker rim and a faint shadow below, and shows no symbol', async ({ page }) => {
      const { close, minimize, maximize } = await surface.open(page);
      const all = [close, minimize, maximize];
      await expect(close).toBeVisible();
      const themes = surface.name === 'top bar' ? (['Dark', 'Light', 'Dark Blue'] as const) : (['the page'] as const);
      for (const theme of themes) {
        if (theme === 'Light' || theme === 'Dark Blue') await chooseInSettings(page, theme);
        await page.mouse.move(600, 400);
        await expectMacLook(all);
        await expect.poll(() => symbolsShown(all), { message: `${theme}: no symbol at rest` }).toEqual([false, false, false]);
        for (const [i, button] of all.entries()) {
          const look = await buttonLook(button);
          const label = `${theme}, ${[RED, YELLOW, GREEN][i]}`;
          expect(look.border, `${label}: border`).toBe(`solid ${BORDERS[i]}`);
          expect(look.borders, `${label}: the same border on every side`).toEqual([look.border, look.border, look.border]);
          expect(look.borderWidths, `${label}: a hairline border, as Chromium computes it`).toEqual(['1px', '1px', '1px', '1px']);
          expect(await declaredBorderWidths(button), `${label}: declared border width in px`).toEqual([0.5]);
          expectRestGlow(look, i, label);
          expect(look.filter, `${label}: no filter at rest`).toBe('none');
        }
      }
    });

    // REQ-4, REQ-5, REQ-7, REQ-11: pointer over the group → the three symbols in their dark shades; the hovered dot gets no glow or filter
    test('the pointer over any dot shows ×, − and the outward triangles in their dark shades, with no glow or filter on the hovered dot', async ({ page }) => {
      const { close, minimize, maximize } = await surface.open(page);
      const all = [close, minimize, maximize];
      await expect(close).toBeVisible();
      await page.mouse.move(600, 400);
      const rest = await Promise.all(all.map(buttonLook));
      for (const [i, button] of all.entries()) {
        await page.mouse.move(600, 400);
        await button.hover();
        await expect.poll(() => symbolsShown(all), { message: `symbols with the pointer over dot ${i}` }).toEqual([true, true, true]);
        expect(await symbolColours(all), 'each symbol in the dark shade of its dot').toEqual(SYMBOLS);
        for (const box of await boxes(all.map((b) => b.locator('svg:visible')))) {
          expect(box.width, '8 px symbol').toBeCloseTo(8, 0);
          expect(box.height, '8 px symbol').toBeCloseTo(8, 0);
        }
        expect(await Promise.all(all.map(glyphShape)), 'red ×, yellow −, green triangles that point out').toEqual(['cross', 'minus', 'out']);
        // Wait past the 0.4 s transitions: the hovered dot must still look as at rest.
        await page.waitForTimeout(500);
        const hovered = await buttonLook(button);
        expect(hovered, `dot ${i} under the pointer looks as at rest: no glow, no brightness`).toEqual(rest[i]);
      }
    });

    // REQ-27, REQ-28, REQ-29, REQ-30, REQ-34 (they replace REQ-8), REQ-21, REQ-22: the press highlight while the pointer button is down over the dot
    test('a pressed dot lights up: lighter fill, a halo of its colour, a vivid symbol and a larger size, drawn above the bar, while nothing else moves', async ({ page }) => {
      const { close, minimize, maximize } = await surface.open(page);
      const all = [close, minimize, maximize];
      await expect(close).toBeVisible();
      const logo = topBar(page).getByText('VX', { exact: true });
      const withLogo = surface.name === 'top bar';
      for (const [i, button] of all.entries()) {
        const name = (await button.getAttribute('aria-label'))!;
        await page.mouse.move(600, 400);
        await expect.poll(async () => (await pressLook(button)).layerOpacity, `${name}: no highlight at rest`).toBe('0');
        // The previous dot fades back to its size in 0.4 s: wait until every dot is at rest.
        await expect.poll(async () => (await Promise.all(all.map(pressLook))).map((l) => l.transform), 'every dot at its size').toEqual(['none', 'none', 'none']);
        const restBox = (await button.boundingBox())!;
        const others = all.filter((other) => other !== button);
        const placesAtRest = await boxes(withLogo ? [...others, logo] : others);
        await button.hover();
        const hoverSymbol = (await symbolColours([button]))[0]!;
        await page.mouse.down();
        await expect.poll(async () => (await pressLook(button)).layerOpacity, `${name} pressed: the highlight layer is opaque`).toBe('1');
        await expect.poll(async () => (await pressLook(button)).transform, `${name} pressed: 12 % larger`).toBe('matrix(1.12, 0, 0, 1.12, 0, 0)');
        const look = await pressLook(button);

        // REQ-27: a lighter fill, from the pressed glow at the bottom centre to the pressed fill.
        const layer = radialGradient(look.layerImage);
        expect(layer, `${name} pressed: one radial gradient, got ${look.layerImage}`).not.toBeNull();
        expect(layer!.stops.map((s) => s.colour), `${name} pressed: pressed glow, pressed fill`).toEqual([PRESSED_GLOWS[i], PRESSED[i]]);
        expect(layer!.stops[1]!.position, `${name} pressed: the pressed fill at 70 %`).toBe('70%');
        expect(luminance(PRESSED[i]!), `${name}: the pressed fill is lighter than the fill`).toBeGreaterThan(luminance([RED, YELLOW, GREEN][i]!));
        expect(look.filter, `${name} pressed: no filter`).toBe('none');
        // REQ-29: a soft halo of the dot's own colour.
        expect(look.layerShadow, `${name} pressed: the halo`).toBe(`${HALOS[i]} 0px 0px 3px 1px`);
        expect(hueDistance(HALOS[i]!, [RED, YELLOW, GREEN][i]!), `${name}: the halo hue is the hue of the dot`).toBeLessThan(20);
        // REQ-30: the symbol takes the vivid shade, more vivid than on hover.
        expect(hoverSymbol, `${name}: the hover symbol`).toBe(SYMBOLS[i]);
        expect(look.symbol, `${name} pressed: the vivid symbol`).toBe(SYMBOLS_PRESSED[i]);
        expect(chroma(look.symbol), `${name}: pressed symbol more vivid than on hover`).toBeGreaterThan(chroma(hoverSymbol));
        await expect.poll(() => symbolsShown([button]), `${name} pressed: the symbol shows`).toEqual([true]);
        // REQ-28: larger, drawn above the neighbours; REQ-21, REQ-22: the other dots and the logo keep their place.
        const pressedBox = (await button.boundingBox())!;
        expect(pressedBox.width, `${name} pressed: wider than at rest`).toBeGreaterThan(restBox.width);
        expect(pressedBox.x + pressedBox.width / 2, `${name} pressed: same centre`).toBeCloseTo(restBox.x + restBox.width / 2, 1);
        expect(look.zIndex, `${name} pressed: above the neighbours`).toBe('1');
        expect(await boxes(withLogo ? [...others, logo] : others), `${name} pressed: nothing else moves`).toEqual(placesAtRest);
        // The halo (3 px blur, 1 px spread) and the larger dot are not clipped by any ancestor.
        const clippedBy = await button.evaluate((element, margin) => {
          const box = element.getBoundingClientRect();
          for (let node = element.parentElement; node; node = node.parentElement) {
            const s = getComputedStyle(node);
            if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
            const r = node.getBoundingClientRect();
            if (box.left - margin < r.left || box.right + margin > r.right || box.top - margin < r.top || box.bottom + margin > r.bottom) return node.className || node.tagName;
          }
          return null;
        }, 4);
        expect(clippedBy, `${name} pressed: the halo is not clipped`).toBeNull();
        await page.mouse.move(600, 400);
        await page.mouse.up();
      }
      expect(await windowCalls(page), 'releasing away from the button asks nothing').toEqual([]);
    });

    // REQ-31, REQ-32, REQ-34: the highlight fades in on press and fades out in 0.3 to 0.5 s; durations as declared, never measured with a clock
    test('the press highlight fades in over 0.12 s and fades out over 0.4 s after release', async ({ page }) => {
      const { close, minimize, maximize } = await surface.open(page);
      await expect(close).toBeVisible();
      for (const button of [close, minimize, maximize]) {
        const name = (await button.getAttribute('aria-label'))!;
        await page.mouse.move(600, 400);
        const rest = await pressLook(button);
        const fadeOut = fades(rest);
        expect(fadeOut, `${name}: fade out on release`).toEqual(expect.objectContaining({ transform: '0.4s', color: '0.4s', layerOpacity: '0.4s' }));
        for (const duration of [fadeOut.transform, fadeOut.color, fadeOut.layerOpacity]) {
          expect(parseFloat(duration!), `${name}: fade out about 0.3 to 0.5 s`).toBeGreaterThanOrEqual(0.3);
          expect(parseFloat(duration!), `${name}: fade out about 0.3 to 0.5 s`).toBeLessThanOrEqual(0.5);
        }

        await button.hover();
        await page.mouse.down();
        await expect.poll(async () => (await pressLook(button)).layerOpacity, `${name} pressed`).toBe('1');
        const pressed = await pressLook(button);
        const fadeIn = fades(pressed);
        expect(fadeIn, `${name}: fade in on press`).toEqual(expect.objectContaining({ transform: '0.12s', color: '0.12s', layerOpacity: '0.12s' }));
        await page.mouse.up();
        await expect.poll(async () => (await pressLook(button)).layerOpacity, `${name} released: the highlight fades out`).toBe('0');
      }
    });

    // REQ-33, REQ-34: the pointer leaves a pressed dot before release → the highlight fades out, and the release runs no action
    test('a press that leaves the dot before release fades the highlight out and asks nothing', async ({ page }) => {
      const { close, minimize, maximize } = await surface.open(page);
      await expect(close).toBeVisible();
      for (const button of [close, minimize, maximize]) {
        const name = (await button.getAttribute('aria-label'))!;
        await button.hover();
        await page.mouse.down();
        await expect.poll(async () => (await pressLook(button)).layerOpacity, `${name} pressed`).toBe('1');
        await page.mouse.move(600, 400);
        await expect.poll(async () => (await pressLook(button)).layerOpacity, `${name}: pointer away, button still down: no highlight`).toBe('0');
        const away = await pressLook(button);
        expect(away.transform, `${name}: pointer away: back to its size`).toBe('none');
        expect(away.symbol, `${name}: pointer away: no vivid symbol`).not.toBe(SYMBOLS_PRESSED[[close, minimize, maximize].indexOf(button)]);
        expect(transitionDurations({ transitionProperty: away.layerTransitionProperty, transitionDuration: away.layerTransitionDuration })['opacity'], `${name}: it fades out`).toBe('0.4s');
        await page.mouse.up();
      }
      expect(await windowCalls(page), 'a release away from the dot asks nothing').toEqual([]);
    });

    // REQ-6, REQ-11: outward triangles when a click maximizes, inward when it restores, following each change
    test('the green dot shows inward triangles while maximized and outward triangles otherwise, following each change', async ({ page }) => {
      const { maximize, restore } = await surface.open(page, { maximized: true });
      await expect(restore).toBeVisible();
      await restore.hover();
      await expect.poll(() => glyphShape(restore), { message: 'maximized: triangles point in' }).toBe('in');
      await emitMaximized(page, false);
      await expect(maximize).toBeVisible();
      await expect.poll(() => glyphShape(maximize), { message: 'not maximized: triangles point out' }).toBe('out');
      await emitMaximized(page, true);
      await expect(restore).toBeVisible();
      await expect.poll(() => glyphShape(restore), { message: 'maximized again: triangles point in' }).toBe('in');
    });
  });
}

const blurWindow = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('blur')));
const focusWindow = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event('focus')));

/** Flat grey dots of an inactive window: the grey fill and border on every side, no gradient, no shadow, no symbol. */
async function expectGreyDots(buttons: Locator[], grey: { fill: string; border: string }, label: string): Promise<void> {
  for (const [i, button] of buttons.entries()) {
    await expect.poll(async () => (await buttonLook(button)).background, `${label}, dot ${i}: grey fill`).toBe(grey.fill);
    const look = await buttonLook(button);
    expect(look.border, `${label}, dot ${i}: grey border`).toBe(`solid ${grey.border}`);
    expect(look.borders, `${label}, dot ${i}: the same border on every side`).toEqual([look.border, look.border, look.border]);
    expect(look.image, `${label}, dot ${i}: no gradient`).toBe('none');
    expect(look.shadow, `${label}, dot ${i}: no shadow`).toBe('none');
  }
  expect(await symbolsShown(buttons), `${label}: no symbol`).toEqual([false, false, false]);
}

/** The Golden Gate dots of an active window: fill, border, rest glow and shadow of each dot. */
async function expectColouredDots(buttons: Locator[], label: string): Promise<void> {
  for (const [i, button] of buttons.entries()) {
    await expect.poll(async () => (await buttonLook(button)).background, `${label}, dot ${i}: its colour`).toBe([RED, YELLOW, GREEN][i]);
    const look = await buttonLook(button);
    expect(look.border, `${label}, dot ${i}: its border`).toBe(`solid ${BORDERS[i]}`);
    expectRestGlow(look, i, `${label}, dot ${i}`);
  }
}

// plan-golden_gate_dots, batch inactive-window: grey dots while the window has no focus (REQ-16 to REQ-18), on the StartupPage too (REQ-20)
for (const surface of surfaces) {
  test.describe(`Inactive window dots, ${surface.name}`, () => {
    // The top bar runs in Dark (the browser's stored choice); the StartupPage is always light.
    const grey = surface.name === 'top bar' ? GREY_DARK : GREY_LIGHT;

    // REQ-16, REQ-17, REQ-20, WindowButtons and StartupPage "inactive window": grey on window blur, colours back on window focus
    test('a window blur turns the three dots flat grey with no symbol, and a window focus gives their colours back', async ({ page }) => {
      const { close, minimize, maximize } = await surface.open(page);
      const all = [close, minimize, maximize];
      await expect(close).toBeVisible();
      await page.mouse.move(600, 400);
      await expectColouredDots(all, 'focused window');

      await blurWindow(page);
      await expectGreyDots(all, grey, 'after blur');

      await focusWindow(page);
      await expectColouredDots(all, 'after focus');
      expect(await symbolsShown(all), 'after focus: no symbol at rest').toEqual([false, false, false]);
    });

    // REQ-18, REQ-20, REQ-26: pointer over the group of an inactive window → colours, rest glow, shadow, symbols and the press highlight; pointer away → grey again
    test('with the window inactive, the pointer over the group shows the colours, the rest glow and the symbols, and a press lights up; away from it the dots are grey again', async ({ page }) => {
      const { close, minimize, maximize } = await surface.open(page);
      const all = [close, minimize, maximize];
      await expect(close).toBeVisible();
      await page.mouse.move(600, 400);
      await blurWindow(page);
      await expectGreyDots(all, grey, 'inactive, pointer away');

      await minimize.hover();
      await expectColouredDots(all, 'inactive, pointer over the group');
      await expect.poll(() => symbolsShown(all), { message: 'inactive, pointer over the group: symbols' }).toEqual([true, true, true]);
      expect(await symbolColours(all), 'each symbol in the dark shade of its dot').toEqual(SYMBOLS);
      await page.mouse.down();
      await expect.poll(async () => (await pressLook(minimize)).layerOpacity, 'inactive, yellow pressed: the highlight').toBe('1');
      await page.mouse.move(600, 400);
      await page.mouse.up();

      await expectGreyDots(all, grey, 'inactive, pointer away again');
    });

    // REQ-16, REQ-20, WindowButtons and StartupPage "inactive window": `document.hasFocus()` false at load → grey from the start
    test('a page that loads without the window focus shows grey dots until the window gets the focus', async ({ page }) => {
      await page.addInitScript(() => {
        Document.prototype.hasFocus = () => false;
      });
      const { close, minimize, maximize } = await surface.open(page);
      const all = [close, minimize, maximize];
      await expect(close).toBeVisible();
      await page.mouse.move(600, 400);
      await expectGreyDots(all, grey, 'loaded without focus');

      await focusWindow(page);
      await expectColouredDots(all, 'after focus');
    });
  });
}

// REQ-20, StartupPage "inactive window": the focus is followed without the desktop bridge too
test('StartupPage with no desktop bridge: grey dots on window blur, colours on window focus', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(startupPageUrl({ kind: 'loading' }));
  const { close, minimize, maximize } = windowButtons(page);
  const all = [close, minimize, maximize];
  await expect(close).toBeVisible();
  await page.mouse.move(600, 400);
  await blurWindow(page);
  await expectGreyDots(all, GREY_LIGHT, 'after blur');
  await focusWindow(page);
  await expectColouredDots(all, 'after focus');
  expect(errors).toEqual([]);
});

// REQ-19, ThemeTokens and WindowButtons rule: the grey follows the theme and stays visible on the top bar
test('the grey dots of an inactive window take the grey of each theme and stand out from the top bar in Dark, Light and Dark Blue', async ({ page }) => {
  await installFakeBridge(page);
  await page.goto('/');
  const { close, minimize, maximize } = windowButtons(topBar(page));
  const all = [close, minimize, maximize];
  await expect(close).toBeVisible();
  for (const [theme, attribute, grey] of [['Dark', 'dark', GREY_DARK], ['Light', 'light', GREY_LIGHT], ['Dark Blue', 'dark-blue', GREY_DARK]] as const) {
    if (theme !== 'Dark') await chooseInSettings(page, theme);
    await expect(page.locator('html')).toHaveAttribute('data-theme', attribute);
    await page.mouse.move(600, 400);
    await blurWindow(page);
    await expectGreyDots(all, grey, theme);
    const bar = await topBar(page).evaluate((e) => getComputedStyle(e).backgroundColor);
    // No contract sets a ratio for the grey: "visible" here means its fill or its border is told apart from the bar at 1.5:1 or more.
    const best = Math.max(contrastOf(grey.fill, bar), contrastOf(grey.border, bar));
    expect(best, `${theme}: grey ${grey.fill} / ${grey.border} on the bar ${bar}`).toBeGreaterThanOrEqual(1.5);
    await focusWindow(page);
    await expectColouredDots(all, `${theme}, focused again`);
  }
});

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
  const look = () => Promise.all(all.map(async (b) => ({ ...(await buttonLook(b)), symbol: (await symbolColours([b]))[0] })));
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

// REQ-25, TopBar "Browser": no window buttons and no space kept for them
test('in the browser the top bar has no window buttons and the logo sits at its left end', async ({ page }) => {
  await page.goto('/');
  const bar = topBar(page);
  await expect(bar).toBeVisible();
  for (const name of ['Close', 'Minimize', 'Maximize', 'Restore']) await expect(bar.getByRole('button', { name, exact: true })).toHaveCount(0);
  const logo = (await bar.getByText('VX', { exact: true }).boundingBox())!;
  const contentLeft = await bar.evaluate((e) => {
    const s = getComputedStyle(e);
    return e.getBoundingClientRect().x + parseFloat(s.borderLeftWidth) + parseFloat(s.paddingLeft);
  });
  expect(logo.x, 'the logo is the first thing of the bar').toBeCloseTo(contentLeft, 0);

  await installFakeBridge(page);
  await page.reload();
  const desktopLogo = (await bar.getByText('VX', { exact: true }).boundingBox())!;
  expect(desktopLogo.x - logo.x, 'the desktop window adds the buttons before the logo').toBeGreaterThanOrEqual(14 * 3 + 9 * 2);
});

// plan-golden_gate_dots, batch alignment: the dots start at the distance of the native Golden Gate dots (REQ-21),
// the left end of the bar follows them (REQ-22), and the StartupPage dots start at the same distance (REQ-23).
test.describe('Golden Gate dots alignment', () => {
  /** Left edge of the logo mark, "Vexel", "for Claude" and the installed version, and right edge of "Plan Usage". */
  async function barEnds(page: Page) {
    const bar = topBar(page);
    const version = bar.getByText(/^v\d+\.\d+\.\d+$/);
    await expect(version).toBeVisible();
    const items = [bar.getByText('VX', { exact: true }), bar.getByText('Vexel', { exact: true }), bar.getByText('for Claude', { exact: true }), version];
    const lefts = await Promise.all(items.map(async (item) => (await item.boundingBox())!.x));
    const planUsage = (await bar.getByRole('button', { name: 'Plan Usage', exact: true }).boundingBox())!;
    return { lefts, right: planUsage.x + planUsage.width };
  }

  // REQ-21, REQ-22, TopBar "Desktop window": red dot 20 px from the window edge, logo mark 14 px after the green dot
  test('the red dot starts 20 px from the left window edge, and the logo mark 14 px after the green dot', async ({ page }) => {
    await installFakeBridge(page);
    await page.goto('/');
    const { close, minimize, maximize } = windowButtons(topBar(page));
    await expect(close).toBeVisible();
    await expectMacLook([close, minimize, maximize]);
    const [red, , green] = await boxes([close, minimize, maximize]);
    expect(red!.x, 'red dot from the left window edge').toBeCloseTo(20, 0);
    const logo = (await topBar(page).getByText('VX', { exact: true }).boundingBox())!;
    expect(logo.x - (green!.x + green!.width), 'green dot to logo mark').toBeCloseTo(14, 0);
  });

  // REQ-22, TopBar "Desktop window": the rest of the left end moves with the dots, the right end does not move
  test('the logo, "Vexel", "for Claude" and the version all move right by the same amount as the logo, and "Plan Usage" keeps its place', async ({ page }) => {
    await page.goto('/');
    const browser = await barEnds(page);
    await installFakeBridge(page);
    await page.reload();
    await expect(windowButtons(topBar(page)).close).toBeVisible();
    const desktop = await barEnds(page);
    const shifts = desktop.lefts.map((left, i) => left - browser.lefts[i]!);
    expect(shifts[0], 'the dots and their spacing come before the logo').toBeGreaterThan(0);
    for (const [i, shift] of shifts.entries()) expect(shift, `item ${i} moves as the logo`).toBeCloseTo(shifts[0]!, 0);
    expect(desktop.right, '"Plan Usage" keeps the right end').toBeCloseTo(browser.right, 0);
  });

  // REQ-23, StartupPage "Shows": the startup dots start where the TopBar dots start
  test('the StartupPage red dot starts at the same distance from the left edge as the top bar red dot', async ({ page }) => {
    await installFakeBridge(page);
    await page.goto('/');
    const topBarRed = (await windowButtons(topBar(page)).close.boundingBox())!;
    await page.goto(startupPageUrl({ kind: 'loading' }));
    const { close } = windowButtons(page);
    await expect(close).toBeVisible();
    const startupRed = (await close.boundingBox())!;
    expect(startupRed.x, 'same distance from the left edge').toBeCloseTo(topBarRed.x, 0);
  });
});

test.describe('WindowButtons on the StartupPage', () => {
  const states = [{ kind: 'loading' as const }, { kind: 'error' as const, outputLines: ['first line', 'Backend exited with code 1.'] }];

  for (const state of states) {
    // REQ-23, plan-ui_restyle/REQ-36, REQ-37, StartupPage "Shows" and "Actions": the three buttons at the left of the 38 px bar (plan-dark_blue_theme/REQ-8), outside the drag area, and they act.
    // plan-golden_gate_dots/REQ-23: 20 px from the left edge, as the TopBar dots.
    test(`${state.kind} state: the three buttons sit 20 px from the left, centred in the bar, outside the drag area, and act`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await installFakeBridge(page);
      await page.goto(startupPageUrl(state));
      const { close, minimize, maximize } = windowButtons(page);
      await expect(close).toBeVisible();
      await expectMacLook([close, minimize, maximize]);
      const [red, yellow, green] = await boxes([close, minimize, maximize]);
      expect(red!.x).toBeCloseTo(20, 0);
      // The 1 px bottom line sits inside the 38 px, so the centre may be half a pixel above 19.
      expect(Math.abs(red!.y + red!.height / 2 - 19), 'centred in the 38 px bar').toBeLessThanOrEqual(0.5);
      const middle = (box: { x: number; width: number }) => box.x + box.width / 2;
      for (const x of [middle(red!), (red!.x + red!.width + yellow!.x) / 2, middle(yellow!), (yellow!.x + yellow!.width + green!.x) / 2, middle(green!)]) {
        expect(await regionAt(page, x, 19), `at ${x}`).toBe('no-drag');
      }
      expect(await regionAt(page, green!.x + 40, 19), 'the bar right of the buttons').toBe('drag');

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

  // REQ-28, StartupPage "Shows": keyboard focus shows a 2 px #2563eb ring 2 px away
  test('keyboard focus on a button shows the 2 px accent ring 2 px away', async ({ page }) => {
    await installFakeBridge(page);
    await page.goto(startupPageUrl({ kind: 'loading' }));
    const { close } = windowButtons(page);
    await expect(close).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    const ring = await close.evaluate((e) => {
      const s = getComputedStyle(e);
      return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.outlineOffset];
    });
    expect(ring).toEqual(['solid', '2px', 'rgb(37, 99, 235)', '2px']);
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
    expect(errors).toEqual([]);
  });
});
