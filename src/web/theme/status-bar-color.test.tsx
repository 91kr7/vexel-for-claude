// @vitest-environment jsdom
// Tests of plan-unified_ui, batch phone-app: StatusBarColor spec (REQ-94, REQ-95). The real colours are in e2e/installed-app.spec.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, rerenderLast, unmountAll } from '../settings/settings-test-support';
import { type TopOfScreen, useStatusBarColor } from './status-bar-color';

let meta: HTMLMetaElement;

function StatusBar({ view }: { view: TopOfScreen }) {
  useStatusBarColor(view);
  return null;
}

/** The page: each surface over the one before, with the computed colour that the browser gives. */
function showPage(surfaces: { page: string; topBar: string; header?: string }, view: TopOfScreen = 'list'): void {
  const colors = new Map<Element, string>();
  const page = document.createElement('div');
  colors.set(page, surfaces.page);
  page.innerHTML = '<div class="top-bar"></div><div class="main-view is-leaving"><div class="session-header"></div></div><div class="main-view"><div class="session-header"></div></div>';
  colors.set(page.querySelector('.top-bar')!, surfaces.topBar);
  colors.set(page.querySelector('.is-leaving .session-header')!, 'rgb(1, 1, 1)');
  colors.set(page.querySelector('.main-view:not(.is-leaving) .session-header')!, surfaces.header ?? 'rgb(9, 9, 9)');
  vi.stubGlobal('getComputedStyle', (element: Element) => ({ backgroundColor: colors.get(element) ?? 'rgba(0, 0, 0, 0)' }));
  document.body.append(page);
  mount(<StatusBar view={view} />);
}

/** The declared colour as three channels: the exact form of the text is free. */
function declared(): number[] {
  expect(meta.content).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
  return meta.content.match(/\d+/g)!.map(Number);
}

function expectNear(color: number[]): void {
  const now = declared();
  for (const [channel, value] of color.entries()) expect(Math.abs(now[channel]! - value), `${now} near ${color}`).toBeLessThanOrEqual(1);
}

beforeEach(() => {
  meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = 'first';
  document.head.append(meta);
});

afterEach(() => {
  unmountAll();
  meta.remove();
  vi.unstubAllGlobals();
});

describe('StatusBarColor', () => {
  it('mixes a translucent surface with the one behind it', () => {
    showPage({ page: 'rgb(0, 0, 0)', topBar: 'rgba(200, 100, 40, 0.5)' });
    expectNear([100, 50, 20]);
  });

  it('follows the shown view, and leaves out a session view that is going away', () => {
    showPage({ page: 'rgb(0, 0, 0)', topBar: 'rgb(10, 20, 30)', header: 'rgb(40, 50, 60)' });
    expectNear([10, 20, 30]);
    rerenderLast(<StatusBar view="session" />);
    expectNear([40, 50, 60]);
    rerenderLast(<StatusBar view="list" />);
    expectNear([10, 20, 30]);
  });

  // The browser gives this form for a colour made with color-mix(): its channels go from 0 to 1.
  it.each([
    ['opaque', 'color(srgb 0.8 0.4 0.2)', [204, 102, 51]],
    ['translucent', 'color(srgb 0.8 0.4 0.2 / 0.5)', [102, 51, 26]],
  ])('reads an %s colour in the form color(srgb …)', (_name, topBar, color) => {
    showPage({ page: 'rgb(0, 0, 0)', topBar });
    expectNear(color);
  });

  it('changes nothing without a readable colour or without the meta', () => {
    showPage({ page: 'rgba(0, 0, 0, 0)', topBar: 'rgba(10, 20, 30, 0.5)' });
    expect(meta.content).toBe('first');
    meta.remove();
    expect(() => showPage({ page: 'rgb(0, 0, 0)', topBar: 'rgb(10, 20, 30)' })).not.toThrow();
  });
});
