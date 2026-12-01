// @vitest-environment jsdom
// Tests of plan-keyboard_shortcuts, batch shortcuts-panel, plan-settings_dialog, batch shortcuts-section, and plan-macos_support,
// batch mac-terminal: useShortcutKeys spec and the dialog rule.
import { flushSync } from 'react-dom';
import { type Root, createRoot } from 'react-dom/client';
import { type Mock, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ShortcutCommand } from './shortcut-map';
import { isMacEditingKey, useShortcutKeys } from './shortcut-keys';
import { pageUserShortcutKeys } from './user-shortcut-keys';

function Listener({ run }: { run: (command: ShortcutCommand) => void }) {
  useShortcutKeys(run);
  return null;
}

let root: Root | undefined;
let field: HTMLInputElement;
let reached: Mock<(event: Event) => void>;
let run: Mock<(command: ShortcutCommand) => void>;

// The shell may export NODE_ENV=production, where React has no `act`: flushSync commits the render and its effects at once.
beforeEach(() => {
  field = document.createElement('input');
  document.body.append(field);
  reached = vi.fn<(event: Event) => void>();
  field.addEventListener('keydown', reached);
  run = vi.fn<(command: ShortcutCommand) => void>();
  root = createRoot(document.createElement('div'));
  flushSync(() => root?.render(<Listener run={run} />));
});

afterEach(() => {
  root?.unmount();
  root = undefined;
  document.body.replaceChildren();
  pageUserShortcutKeys().restoreAll();
  vi.unstubAllGlobals();
});

function openDialog(className?: string): HTMLElement {
  const dialog = document.createElement('div');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  if (className !== undefined) dialog.className = `modal ${className}`;
  document.body.append(dialog);
  return dialog;
}

interface Keys {
  ctrl?: boolean;
  alt?: boolean;
  shift?: boolean;
  meta?: boolean;
  key?: string;
}

const keydown = (code: string, keys: Keys = {}) =>
  new KeyboardEvent('keydown', {
    code,
    key: keys.key ?? code,
    ctrlKey: keys.ctrl ?? false,
    altKey: keys.alt ?? false,
    shiftKey: keys.shift ?? false,
    metaKey: keys.meta ?? false,
    bubbles: true,
    cancelable: true,
  });

/** Dispatches a keydown on the text field and tells whether it was cancelled. */
function press(code: string, keys: Keys = {}): KeyboardEvent {
  const event = keydown(code, keys);
  field.dispatchEvent(event);
  return event;
}

const pageOn = (platform: string) => vi.stubGlobal('navigator', { platform });

const altS = () => press('KeyS', { alt: true, key: 's' });

describe('useShortcutKeys', () => {
  // plan-settings_dialog/REQ-25, plan-keyboard_shortcuts/REQ-40, REQ-41: with no dialog, Alt+S runs, is cancelled and stopped, also inside a text field
  it('runs Alt+S with no dialog open, cancels it and keeps it from the focused element', () => {
    const event = altS();
    expect(run).toHaveBeenCalledTimes(1);
    expect(run).toHaveBeenCalledWith({ kind: 'open-shortcut-settings' });
    expect(event.defaultPrevented).toBe(true);
    expect(reached).not.toHaveBeenCalled();
  });

  // plan-keyboard_shortcuts/REQ-42, useShortcutKeys contract: while a dialog is open, every map key does nothing and passes untouched
  it.each([
    ['Alt+S', 'KeyS', { alt: true, key: 's' }],
    ['Alt+N', 'KeyN', { alt: true }],
    ['Alt+A', 'KeyA', { alt: true }],
    ['Alt+Down', 'ArrowDown', { alt: true }],
    ['Alt+Shift+Q', 'KeyQ', { alt: true, shift: true }],
  ] as const)('blocks %s while a dialog is open', (_, code, keys) => {
    openDialog();
    const event = press(code, keys);
    expect(run).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(reached).toHaveBeenCalledTimes(1);
  });

  // plan-settings_dialog/REQ-24, useShortcutKeys contract: no exception, a dialog with the old shortcuts-panel class blocks Alt+S too
  it('blocks Alt+S while a dialog with the class shortcuts-panel is open', () => {
    openDialog('shortcuts-panel');
    const event = altS();
    expect(run).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(reached).toHaveBeenCalledTimes(1);
  });

  // plan-settings_dialog/REQ-25, SettingsDialog invariant: Alt+S does nothing while the settings popup is open
  it('blocks Alt+S while the settings popup is open', () => {
    openDialog('settings-dialog');
    const event = altS();
    expect(run).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(reached).toHaveBeenCalledTimes(1);
  });

  // plan-keyboard_shortcuts/REQ-44, ShortcutMap contract: the handler never runs a terminal key, it passes untouched to SessionView
  it.each([
    ['Ctrl+Shift+F', 'KeyF', { ctrl: true, shift: true, key: 'F' }],
    ['Ctrl+=', 'Equal', { ctrl: true, key: '=' }],
    ['Ctrl+0', 'Digit0', { ctrl: true, key: '0' }],
    ['Ctrl+Shift+L', 'KeyL', { ctrl: true, shift: true, key: 'L' }],
  ] as const)('lets the terminal key %s pass untouched', (_, code, keys) => {
    const event = press(code, keys);
    expect(run).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(reached).toHaveBeenCalledTimes(1);
  });

  // plan-keyboard_shortcuts/REQ-41: the editing keys of a text field pass untouched
  it.each([
    ['Ctrl+A', 'KeyA', { ctrl: true, key: 'a' }],
    ['S', 'KeyS', { key: 's' }],
    ['Shift+S', 'KeyS', { shift: true, key: 'S' }],
  ] as const)('lets the editing key %s pass untouched', (_, code, keys) => {
    const event = press(code, keys);
    expect(run).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(reached).toHaveBeenCalledTimes(1);
  });

  // useShortcutKeys contract: unmount removes the listener
  it('does nothing after unmount', () => {
    root?.unmount();
    root = undefined;
    const event = altS();
    expect(run).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });
});

const MAC_EDITING_KEYS = [
  ['⌘C', 'KeyC', 'c'],
  ['⌘V', 'KeyV', 'v'],
  ['⌘X', 'KeyX', 'x'],
  ['⌘Z', 'KeyZ', 'z'],
  ['⌘A', 'KeyA', 'a'],
] as const;

describe('isMacEditingKey', () => {
  // useShortcutKeys contract: on macOS, Cmd alone with C, V, X, Z or A is an editing key
  it.each(MAC_EDITING_KEYS)('gives true for %s on macOS', (_, code, key) => {
    pageOn('MacIntel');
    expect(isMacEditingKey(keydown(code, { meta: true, key }))).toBe(true);
    expect(isMacEditingKey(keydown(code, { meta: true, key: key.toUpperCase() }))).toBe(true);
  });

  // useShortcutKeys contract: the typed character or the physical key decides (other layouts)
  it('gives true for the typed character on another physical key, and for the physical key that types another character', () => {
    pageOn('MacIntel');
    expect(isMacEditingKey(keydown('KeyI', { meta: true, key: 'c' }))).toBe(true);
    expect(isMacEditingKey(keydown('KeyV', { meta: true, key: 'k' }))).toBe(true);
  });

  // useShortcutKeys contract: only Cmd with no Ctrl, Alt or Shift
  it.each([
    ['⌃⌘C', { meta: true, ctrl: true, key: 'c' }],
    ['⌥⌘C', { meta: true, alt: true, key: 'c' }],
    ['⇧⌘Z', { meta: true, shift: true, key: 'Z' }],
    ['⌃C', { ctrl: true, key: 'c' }],
    ['C', { key: 'c' }],
  ] as const)('gives false for %s on macOS', (_, keys) => {
    pageOn('MacIntel');
    const code = keys.key.toUpperCase() === 'Z' ? 'KeyZ' : 'KeyC';
    expect(isMacEditingKey(keydown(code, keys))).toBe(false);
  });

  it('gives false for Cmd with another letter on macOS', () => {
    pageOn('MacIntel');
    expect(isMacEditingKey(keydown('KeyB', { meta: true, key: 'b' }))).toBe(false);
  });

  // plan-macos_support/REQ-65, REQ-66: false on every other system
  it.each(MAC_EDITING_KEYS)('gives false for Meta with the key of %s on Linux', (_, code, key) => {
    pageOn('Linux x86_64');
    expect(isMacEditingKey(keydown(code, { meta: true, key }))).toBe(false);
  });
});

describe('useShortcutKeys on macOS', () => {
  // plan-macos_support/REQ-61, REQ-62: ⌘C, ⌘V, ⌘X, ⌘Z and ⌘A pass untouched inside a text field
  it.each(MAC_EDITING_KEYS)('lets %s pass untouched in a text field', (_, code, key) => {
    pageOn('MacIntel');
    const event = press(code, { meta: true, key });
    expect(run).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(reached).toHaveBeenCalledTimes(1);
  });

  // useShortcutKeys contract: also outside a text field
  it.each(MAC_EDITING_KEYS)('lets %s pass untouched outside a text field', (_, code, key) => {
    pageOn('MacIntel');
    const outside = vi.fn<(event: Event) => void>();
    document.body.addEventListener('keydown', outside);
    const event = keydown(code, { meta: true, key });
    document.body.dispatchEvent(event);
    expect(run).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(outside).toHaveBeenCalledTimes(1);
  });

  // useShortcutKeys contract: a user key that is one of them takes nothing; another Cmd user key still runs
  it.each(MAC_EDITING_KEYS)('lets %s pass untouched when a user key of a row is that key', (_, code, key) => {
    pageOn('MacIntel');
    pageUserShortcutKeys().set('new-session', { code, modifiers: ['Meta'], character: key });
    const event = press(code, { meta: true, key });
    expect(run).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(reached).toHaveBeenCalledTimes(1);
  });

  it('runs a Cmd user key that is not an editing key', () => {
    pageOn('MacIntel');
    pageUserShortcutKeys().set('new-session', { code: 'KeyK', modifiers: ['Meta'], character: 'k' });
    const event = press('KeyK', { meta: true, key: 'k' });
    expect(run).toHaveBeenCalledWith({ kind: 'new-session' });
    expect(event.defaultPrevented).toBe(true);
    expect(reached).not.toHaveBeenCalled();
  });

  // plan-macos_support/REQ-65, REQ-66: on Linux a user key Meta+C keeps working as a key of its row
  it('runs a user key Meta+C on Linux', () => {
    pageOn('Linux x86_64');
    pageUserShortcutKeys().set('new-session', { code: 'KeyC', modifiers: ['Meta'], character: 'c' });
    const event = press('KeyC', { meta: true, key: 'c' });
    expect(run).toHaveBeenCalledWith({ kind: 'new-session' });
    expect(event.defaultPrevented).toBe(true);
  });
});
