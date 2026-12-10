// @vitest-environment jsdom
// Tests of plan-windows_native, batch windows-keys: ReservedKeys spec, table of a Windows backend.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reservedKeyOwner } from './reserved-keys';
import type { KeyPress } from './shortcut-map';

type Modifier = 'Ctrl' | 'Alt' | 'Shift' | 'Meta';

/** A press written as "Ctrl+Shift+KeyT": the modifiers, then the physical key. */
const press = (combo: string, altGraph = false): KeyPress => {
  const parts = combo.split('+');
  const code = parts.pop()!;
  const has = (modifier: Modifier) => parts.includes(modifier);
  return { code, key: code, ctrlKey: has('Ctrl'), altKey: has('Alt'), shiftKey: has('Shift'), metaKey: has('Meta'), altGraph };
};

const backend = (platform: string) => document.documentElement.setAttribute('data-backend-platform', platform);
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

beforeEach(() => {
  vi.stubGlobal('navigator', { platform: 'Win32' });
  backend('windows');
});
afterEach(() => {
  document.documentElement.removeAttribute('data-backend-platform');
  vi.unstubAllGlobals();
});

describe('reservedKeyOwner on a Windows backend', () => {
  // plan-windows_native/REQ-51: any press with the Windows key
  it.each(['Meta+KeyN', 'Meta+KeyE', 'Meta+Digit1', 'Shift+Meta+KeyS', 'Ctrl+Meta+KeyD', 'Alt+Meta+KeyK', 'Meta+F5', 'Meta+Space'])(
    'gives Windows for %s',
    (combo) => {
      expect(reservedKeyOwner(press(combo))).toBe('Windows');
    },
  );

  // plan-windows_native/REQ-49, REQ-53: every Ctrl+Alt press, with or without Shift
  it.each(['Ctrl+Alt+KeyN', 'Ctrl+Alt+KeyK', 'Ctrl+Alt+KeyB', 'Ctrl+Alt+KeyT', 'Ctrl+Alt+Delete', 'Ctrl+Alt+ArrowLeft', 'Ctrl+Alt+Digit7', 'Ctrl+Alt+Shift+KeyN', 'Ctrl+Alt+Shift+BracketLeft', 'Ctrl+Alt+Semicolon'])(
    'gives Windows for %s',
    (combo) => {
      expect(reservedKeyOwner(press(combo))).toBe('Windows');
    },
  );

  // plan-windows_native/REQ-49: AltGr, which Windows reports as Ctrl+Alt
  it('gives Windows for AltGr with a key', () => {
    expect(reservedKeyOwner(press('Ctrl+Alt+Semicolon', true))).toBe('Windows');
  });

  // plan-windows_native/REQ-52: the Windows system keys
  it.each(['Alt+Tab', 'Alt+Shift+Tab', 'Alt+Escape', 'Alt+F4', 'Alt+Space', 'Ctrl+Escape', 'Ctrl+Shift+Escape'])('gives Windows for %s', (combo) => {
    expect(reservedKeyOwner(press(combo))).toBe('Windows');
  });

  // ReservedKeys: the Windows table replaces the table of the desktop, so the GNOME-only keys are free
  it.each(['Alt+F1', 'Alt+F2', 'Alt+F7', 'Alt+F8', 'Alt+F10'])('gives no owner for %s', (combo) => {
    expect(reservedKeyOwner(press(combo))).toBeNull();
  });

  it.each(['Meta+KeyN', 'Ctrl+Alt+KeyT', 'Alt+F4', 'Alt+F2'])('never gives the desktop for %s', (combo) => {
    expect(reservedKeyOwner(press(combo))).not.toBe('the desktop');
  });

  // ReservedKeys: the Claude Code table stays as on Linux
  it.each(LETTERS)('gives Claude Code for Ctrl+%s', (letter) => {
    expect(reservedKeyOwner(press(`Ctrl+Key${letter}`))).toBe('Claude Code');
  });

  it.each(['Alt+KeyB', 'Alt+KeyD', 'Alt+KeyF', 'Alt+KeyO', 'Alt+KeyP', 'Alt+KeyT', 'Alt+KeyY', 'Alt+KeyM', 'Alt+KeyV', 'Ctrl+Enter', 'Ctrl+Shift+Minus'])(
    'gives Claude Code for %s',
    (combo) => {
      expect(reservedKeyOwner(press(combo))).toBe('Claude Code');
    },
  );

  // ReservedKeys: the browser table stays as on Linux
  it.each(['Ctrl+Shift+KeyT', 'Ctrl+Shift+KeyN', 'Ctrl+Shift+KeyW', 'Ctrl+Tab', 'Ctrl+Shift+Tab', 'Ctrl+PageUp', 'Ctrl+PageDown'])('gives the browser for %s', (combo) => {
    expect(reservedKeyOwner(press(combo))).toBe('the browser');
  });

  // plan-windows_native/REQ-48: the client keys stay free
  it.each(['Alt+KeyN', 'Alt+KeyS', 'Alt+KeyL', 'Ctrl+Shift+KeyF', 'Ctrl+Shift+KeyL', 'Ctrl+Shift+KeyK'])('gives no owner for %s', (combo) => {
    expect(reservedKeyOwner(press(combo))).toBeNull();
  });
});

describe('reservedKeyOwner off a Windows backend', () => {
  // ReservedKeys: Linux and WSL keep the table of the desktop, and Ctrl+Alt with a letter is free there
  it.each(['other', ''])('keeps the Linux table for the backend value "%s"', (value) => {
    backend(value);
    expect(reservedKeyOwner(press('Meta+KeyN'))).toBe('the desktop');
    expect(reservedKeyOwner(press('Alt+F2'))).toBe('the desktop');
    expect(reservedKeyOwner(press('Ctrl+Alt+KeyT'))).toBe('the desktop');
    expect(reservedKeyOwner(press('Ctrl+Alt+KeyK'))).toBeNull();
    expect(reservedKeyOwner(press('Ctrl+Escape'))).toBeNull();
  });

  it('keeps the Linux table with no backend signal', () => {
    document.documentElement.removeAttribute('data-backend-platform');
    expect(reservedKeyOwner(press('Alt+F4'))).toBe('the desktop');
    expect(reservedKeyOwner(press('Ctrl+Alt+KeyN'))).toBeNull();
  });

  // ReservedKeys: the macOS table comes first in the order of the tables
  it('gives the macOS table on a Mac page, whatever the backend signal says', () => {
    vi.stubGlobal('navigator', { platform: 'MacIntel' });
    expect(reservedKeyOwner(press('Meta+KeyQ'))).toBe('macOS');
    expect(reservedKeyOwner(press('Ctrl+Meta+KeyN'))).toBeNull();
  });
});
