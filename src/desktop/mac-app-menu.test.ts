// Tests of plan-macos_support, batch menu-bar-dock: MacAppMenu spec.
import type { MenuItemConstructorOptions } from 'electron';
import { describe, expect, it, vi } from 'vitest';
import { macAppMenuTemplate } from './mac-app-menu.js';

type Item = MenuItemConstructorOptions;

// Label and key that Electron gives a role on macOS when the item sets none (Electron docs, MenuItem roles).
// The app name stays a placeholder: the spec wants "Vexel for Claude" whatever name Electron runs under.
const ROLE_DEFAULTS: Record<string, { label: string; accelerator?: string }> = {
  about: { label: 'About <app name>' },
  services: { label: 'Services' },
  hide: { label: 'Hide <app name>', accelerator: 'Command+H' },
  hideOthers: { label: 'Hide Others', accelerator: 'Command+Alt+H' },
  unhide: { label: 'Show All' },
  quit: { label: 'Quit <app name>', accelerator: 'Command+Q' },
  editMenu: { label: 'Edit' },
  undo: { label: 'Undo', accelerator: 'CommandOrControl+Z' },
  redo: { label: 'Redo', accelerator: 'Shift+CommandOrControl+Z' },
  cut: { label: 'Cut', accelerator: 'CommandOrControl+X' },
  copy: { label: 'Copy', accelerator: 'CommandOrControl+C' },
  paste: { label: 'Paste', accelerator: 'CommandOrControl+V' },
  pasteAndMatchStyle: { label: 'Paste and Match Style', accelerator: 'Shift+CommandOrControl+Alt+V' },
  delete: { label: 'Delete' },
  selectAll: { label: 'Select All', accelerator: 'CommandOrControl+A' },
  reload: { label: 'Reload', accelerator: 'CommandOrControl+R' },
  forceReload: { label: 'Force Reload', accelerator: 'Shift+CommandOrControl+R' },
  toggleDevTools: { label: 'Toggle Developer Tools', accelerator: 'Alt+Command+I' },
  minimize: { label: 'Minimize', accelerator: 'CommandOrControl+M' },
  close: { label: 'Close Window', accelerator: 'CommandOrControl+W' },
};

// The items of Electron's standard macOS Edit menu (role "editMenu").
const STANDARD_EDIT_ROLES = ['undo', 'redo', 'cut', 'copy', 'paste', 'pasteAndMatchStyle', 'delete', 'selectAll'];

const FORBIDDEN_ROLES = ['resetZoom', 'zoomIn', 'zoomOut', 'zoom', 'togglefullscreen', 'viewMenu', 'windowMenu', 'appMenu'];

const labelOf = (item: Item) => item.label ?? ROLE_DEFAULTS[item.role ?? '']?.label;

// Accelerator as a sorted set of macOS keys: Cmd, Ctrl, Alt (Option), Shift, then the key.
function keysOf(item: Item): string | undefined {
  const accelerator = item.accelerator ?? ROLE_DEFAULTS[item.role ?? '']?.accelerator;
  if (typeof accelerator !== 'string') return undefined;
  const aliases: Record<string, string> = {
    command: 'Cmd', cmd: 'Cmd', commandorcontrol: 'Cmd', cmdorctrl: 'Cmd',
    control: 'Ctrl', ctrl: 'Ctrl', alt: 'Alt', option: 'Alt', shift: 'Shift',
  };
  const parts = accelerator.split('+').map((part) => aliases[part.toLowerCase()] ?? part.toUpperCase());
  const order = ['Ctrl', 'Alt', 'Shift', 'Cmd'];
  const modifiers = parts.filter((part) => order.includes(part)).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return [...modifiers, ...parts.filter((part) => !order.includes(part))].join('+');
}

const submenuOf = (item: Item | undefined): Item[] => (Array.isArray(item?.submenu) ? item.submenu : []);
const notSeparator = (item: Item) => item.type !== 'separator';
const menu = (label: string, quit = () => undefined) => {
  const found = macAppMenuTemplate({ quit }).find((item) => labelOf(item) === label);
  expect(found, `menu "${label}"`).toBeDefined();
  return found;
};
const allItems = (items: Item[]): Item[] => items.flatMap((item) => [item, ...allItems(submenuOf(item))]);

describe('MacAppMenu menus', () => {
  // MacAppMenu: four menus, in this order
  it('has the menus "Vexel for Claude", "Edit", "View" and "Window", in this order', () => {
    expect(macAppMenuTemplate({ quit: () => undefined }).map(labelOf)).toEqual(['Vexel for Claude', 'Edit', 'View', 'Window']);
  });

  // MacAppMenu: app menu items, labels with the name "Vexel for Claude" whatever name Electron runs under
  it('has About, Services, Hide, Hide Others, Show All, then Quit in the "Vexel for Claude" menu', () => {
    const items = submenuOf(menu('Vexel for Claude')).filter(notSeparator);
    expect(items.map((item) => [labelOf(item), keysOf(item)])).toEqual([
      ['About Vexel for Claude', undefined],
      ['Services', undefined],
      ['Hide Vexel for Claude', 'Cmd+H'],
      ['Hide Others', 'Alt+Cmd+H'],
      ['Show All', undefined],
      ['Quit Vexel for Claude', 'Cmd+Q'],
    ]);
  });

  // MacAppMenu: separators split the groups, Quit is the last group
  it('splits the groups of the "Vexel for Claude" menu with single separators, one right before Quit', () => {
    const items = submenuOf(menu('Vexel for Claude'));
    const kinds = items.map((item) => (item.type === 'separator' ? '-' : 'item'));
    expect(kinds[0]).toBe('item');
    expect(kinds.at(-1)).toBe('item');
    expect(kinds.join(' ')).not.toContain('- -');
    expect(items.at(-2)?.type).toBe('separator');
  });

  // MacAppMenu: the standard macOS Edit menu
  it('has the standard Edit menu', () => {
    const edit = menu('Edit');
    if (edit?.role === 'editMenu') return;
    const roles = submenuOf(edit).filter(notSeparator).map((item) => item.role);
    expect(roles).toEqual(expect.arrayContaining(STANDARD_EDIT_ROLES));
    expect(submenuOf(edit).some((item) => labelOf(item) === 'Speech')).toBe(true);
  });

  // MacAppMenu: View keeps only the items of the Linux menu
  it('has only Reload, Force Reload and Toggle Developer Tools in the View menu', () => {
    const items = submenuOf(menu('View')).filter(notSeparator);
    expect(items.map((item) => [labelOf(item), keysOf(item)])).toEqual([
      ['Reload', 'Cmd+R'],
      ['Force Reload', 'Shift+Cmd+R'],
      ['Toggle Developer Tools', 'Alt+Cmd+I'],
    ]);
  });

  // plan-macos_support/REQ-40: Window menu with Minimize (⌘M) and Close (⌘W)
  it('has only Minimize (⌘M) and Close (⌘W) in the Window menu', () => {
    const items = submenuOf(menu('Window')).filter(notSeparator);
    expect(items.map((item) => [labelOf(item), keysOf(item)])).toEqual([
      ['Minimize', 'Cmd+M'],
      ['Close', 'Cmd+W'],
    ]);
  });

  // MacAppMenu: no zoom item and no full screen item, in any menu
  it('has no zoom item and no full screen item in any menu', () => {
    const items = allItems(macAppMenuTemplate({ quit: () => undefined }));
    expect(items.filter((item) => FORBIDDEN_ROLES.includes(item.role ?? '')).map((item) => item.role)).toEqual([]);
    expect(items.map(labelOf).filter((label) => /zoom|full ?screen|actual size/i.test(label ?? ''))).toEqual([]);
  });
});

describe('MacAppMenu actions', () => {
  // plan-macos_support/REQ-41: Quit runs the quit action of DesktopApp, and nothing else
  it('"Quit Vexel for Claude" runs the quit action once, not the built-in quit role', () => {
    const quit = vi.fn();
    const item = submenuOf(macAppMenuTemplate({ quit })[0]).find((entry) => labelOf(entry) === 'Quit Vexel for Claude');
    expect(item?.role).toBeUndefined();
    item?.click?.({} as never, undefined, {} as never);
    expect(quit).toHaveBeenCalledTimes(1);
  });

  // plan-macos_support/REQ-41: building the menu runs no action
  it('runs no quit while the menu is built', () => {
    const quit = vi.fn();
    macAppMenuTemplate({ quit });
    expect(quit).not.toHaveBeenCalled();
  });

  // plan-macos_support/REQ-40: Close and Minimize act on the focused window (Electron roles)
  it('closes and minimizes the focused window', () => {
    const items = submenuOf(menu('Window'));
    expect(items.find((item) => labelOf(item) === 'Close')?.role).toBe('close');
    expect(items.find((item) => labelOf(item) === 'Minimize')?.role).toBe('minimize');
  });

  // plan-macos_support/REQ-41: no other item of the menus runs the quit action
  it('runs the quit action from the Quit item only', () => {
    const quit = vi.fn();
    const items = allItems(macAppMenuTemplate({ quit })).filter((item) => labelOf(item) !== 'Quit Vexel for Claude');
    for (const item of items) item.click?.({} as never, undefined, {} as never);
    expect(quit).not.toHaveBeenCalled();
  });
});
