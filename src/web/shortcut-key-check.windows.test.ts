// @vitest-environment jsdom
// Tests of plan-windows_native, batch windows-keys: ShortcutKeyCheck spec on a Windows backend, and the default keys of the
// ShortcutMap there (REQ-48, REQ-49, REQ-51).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { checkDefaultKeys, checkPress } from './shortcut-key-check';
import { type KeyPress, SHORTCUTS, defaultShortcuts, rowKeysText } from './shortcut-map';
import { UserShortcutKeysStore } from './user-shortcut-keys';

type Modifier = 'Ctrl' | 'Alt' | 'Shift' | 'Meta';

const press = (combo: string, altGraph = false): KeyPress => {
  const parts = combo.split('+');
  const code = parts.pop()!;
  const has = (modifier: Modifier) => parts.includes(modifier);
  return { code, key: code, ctrlKey: has('Ctrl'), altKey: has('Alt'), shiftKey: has('Shift'), metaKey: has('Meta'), altGraph };
};
const rejected = (message: string) => ({ accepted: false, message });
const backend = (platform: string) => document.documentElement.setAttribute('data-backend-platform', platform);

beforeEach(() => {
  vi.stubGlobal('navigator', { platform: 'Win32' });
  backend('windows');
});
afterEach(() => {
  document.documentElement.removeAttribute('data-backend-platform');
  vi.unstubAllGlobals();
});

describe('checkPress on a Windows backend', () => {
  // plan-windows_native/REQ-53, REQ-52: Ctrl+Alt, AltGr, Alt+F4 and the Windows key are named as keys of Windows
  it.each([
    ['Ctrl+Alt+KeyN', false],
    ['Ctrl+Alt+Shift+KeyN', false],
    ['Ctrl+Alt+Semicolon', true],
    ['Alt+F4', false],
    ['Meta+KeyN', false],
    ['Shift+Meta+KeyN', false],
    ['Ctrl+Meta+KeyN', false],
    ['Alt+Tab', false],
    ['Ctrl+Escape', false],
    ['Ctrl+Shift+Escape', false],
  ] as const)('rejects %s with "Used by Windows" (AltGr %s)', (combo, altGraph) => {
    expect(checkPress('new-session', press(combo, altGraph), new UserShortcutKeysStore())).toEqual(rejected('Used by Windows'));
  });

  // ShortcutKeyCheck rule 1 still holds for presses with no Ctrl, no Alt and no Meta
  it.each(['Shift+KeyK', 'KeyK', 'Enter', 'Escape'])('rejects %s with "Use Ctrl or Alt in the shortcut"', (combo) => {
    expect(checkPress('new-session', press(combo), new UserShortcutKeysStore())).toEqual(rejected('Use Ctrl or Alt in the shortcut'));
  });

  // ShortcutKeyCheck rule 2: Claude Code and the browser keep their owners
  it('rejects Alt+B as used by Claude Code and Ctrl+Shift+T as used by the browser', () => {
    expect(checkPress('new-session', press('Alt+KeyB'), new UserShortcutKeysStore())).toEqual(rejected('Used by Claude Code'));
    expect(checkPress('new-session', press('Ctrl+Shift+KeyT'), new UserShortcutKeysStore())).toEqual(rejected('Used by the browser'));
  });

  // ShortcutKeyCheck rule 3 and 4 are reached as on Linux
  it('rejects a key of another row and accepts a free key', () => {
    expect(checkPress('new-session', press('Alt+KeyL'), new UserShortcutKeysStore())).toEqual(rejected('Already used by Focus the list'));
    expect(checkPress('new-session', press('Alt+F2'), new UserShortcutKeysStore())).toEqual({ accepted: true });
    expect(checkPress('new-session', press('Alt+Shift+KeyK'), new UserShortcutKeysStore())).toEqual({ accepted: true });
  });
});

describe('checkPress off a Windows backend', () => {
  // ShortcutKeyCheck rule 1 on Linux: AltGr and a Meta press without Ctrl or Alt keep the Linux messages
  it('keeps the Linux messages without the Windows signal', () => {
    backend('other');
    expect(checkPress('new-session', press('Ctrl+Alt+Semicolon', true), new UserShortcutKeysStore())).toEqual(rejected('Use Ctrl or Alt in the shortcut'));
    expect(checkPress('new-session', press('Meta+KeyN'), new UserShortcutKeysStore())).toEqual(rejected('Use Ctrl or Alt in the shortcut'));
    expect(checkPress('new-session', press('Alt+F4'), new UserShortcutKeysStore())).toEqual(rejected('Used by the desktop'));
    expect(checkPress('new-session', press('Ctrl+Alt+KeyN'), new UserShortcutKeysStore())).toEqual({ accepted: true });
  });
});

describe('default keys on a Windows backend', () => {
  // plan-windows_native/REQ-48: the default keys and their text are those of Linux
  it('uses the Linux rows and the Linux key text', () => {
    expect(defaultShortcuts()).toBe(SHORTCUTS);
    expect(rowKeysText('terminal-search', new UserShortcutKeysStore())).toBe('Ctrl+Shift+F');
    expect(rowKeysText('new-session', new UserShortcutKeysStore())).toBe('Alt+N');
  });

  // plan-windows_native/REQ-49, REQ-51: no default key uses Ctrl+Alt or the Windows key, so every row passes its check
  it.each(SHORTCUTS.map((row) => row.id))('accepts the default keys of %s', (id) => {
    const row = SHORTCUTS.find((candidate) => candidate.id === id)!;
    for (const key of row.keys) {
      expect(key.modifiers).not.toContain('Meta');
      expect(key.modifiers.includes('Ctrl') && key.modifiers.includes('Alt')).toBe(false);
    }
    expect(checkDefaultKeys(id, new UserShortcutKeysStore())).toEqual({ accepted: true });
  });
});
