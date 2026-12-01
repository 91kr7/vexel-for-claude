// Tests of plan-settings_dialog, batch editable-shortcuts, and plan-macos_support, batch mac-shortcuts: ReservedKeys spec.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reservedKeyOwner } from './reserved-keys';
import type { KeyPress } from './shortcut-map';

type Modifier = 'Ctrl' | 'Alt' | 'Shift' | 'Meta';

/** A press written as "Ctrl+Shift+KeyT": the modifiers, then the physical key. */
const press = (combo: string, key?: string): KeyPress => {
  const parts = combo.split('+');
  const code = parts.pop()!;
  const has = (modifier: Modifier) => parts.includes(modifier);
  return { code, key: key ?? code, ctrlKey: has('Ctrl'), altKey: has('Alt'), shiftKey: has('Shift'), metaKey: has('Meta'), altGraph: false };
};

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

// The page runs on Linux unless a test says otherwise: Node on macOS reports a Mac platform.
beforeEach(() => {
  vi.stubGlobal('navigator', { platform: 'Linux x86_64' });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('reservedKeyOwner', () => {
  // plan-settings_dialog/REQ-29, ReservedKeys table: Ctrl with any letter, alone, belongs to Claude Code
  it.each(LETTERS)('gives Claude Code for Ctrl+%s', (letter) => {
    expect(reservedKeyOwner(press(`Ctrl+Key${letter}`))).toBe('Claude Code');
  });

  // plan-settings_dialog/REQ-29, ReservedKeys table: Alt with B, D, F, O, P, T, Y, M or V, alone, belongs to Claude Code
  it.each(['B', 'D', 'F', 'O', 'P', 'T', 'Y', 'M', 'V'])('gives Claude Code for Alt+%s', (letter) => {
    expect(reservedKeyOwner(press(`Alt+Key${letter}`))).toBe('Claude Code');
  });

  // plan-settings_dialog/REQ-29, ReservedKeys table: Ctrl+Enter and Ctrl+Shift+- belong to Claude Code
  it('gives Claude Code for Ctrl+Enter and Ctrl+Shift+-', () => {
    expect(reservedKeyOwner(press('Ctrl+Enter'))).toBe('Claude Code');
    expect(reservedKeyOwner(press('Ctrl+Shift+Minus', '_'))).toBe('Claude Code');
  });

  // ReservedKeys contract: "alone" means no other modifier, so an extra modifier frees the combination
  it.each(['Ctrl+Shift+KeyK', 'Ctrl+Alt+KeyK', 'Alt+Shift+KeyB', 'Ctrl+Alt+KeyB'])('gives no owner for %s', (combo) => {
    expect(reservedKeyOwner(press(combo))).toBeNull();
  });

  // plan-settings_dialog/REQ-29, ReservedKeys table: any press with Meta belongs to the desktop
  it.each(['Meta+KeyK', 'Ctrl+Meta+KeyK', 'Alt+Meta+Digit1', 'Ctrl+Alt+Shift+Meta+F5'])('gives the desktop for %s', (combo) => {
    expect(reservedKeyOwner(press(combo))).toBe('the desktop');
  });

  // plan-settings_dialog/REQ-29, ReservedKeys table: the desktop keys of Ubuntu GNOME
  it.each([
    'Alt+Tab',
    'Alt+Shift+Tab',
    'Alt+F1',
    'Alt+F2',
    'Alt+F4',
    'Alt+F7',
    'Alt+F8',
    'Alt+F10',
    'Alt+Space',
    'Ctrl+Alt+ArrowUp',
    'Ctrl+Alt+ArrowDown',
    'Ctrl+Alt+ArrowLeft',
    'Ctrl+Alt+ArrowRight',
    'Ctrl+Alt+Shift+ArrowUp',
    'Ctrl+Alt+Shift+ArrowLeft',
    'Ctrl+Alt+KeyT',
    'Ctrl+Alt+Delete',
  ])('gives the desktop for %s', (combo) => {
    expect(reservedKeyOwner(press(combo))).toBe('the desktop');
  });

  // plan-settings_dialog/REQ-29, ReservedKeys table: the keys the browser keeps
  it.each(['Ctrl+Shift+KeyT', 'Ctrl+Shift+KeyN', 'Ctrl+Shift+KeyW', 'Ctrl+Tab', 'Ctrl+Shift+Tab', 'Ctrl+PageUp', 'Ctrl+PageDown'])(
    'gives the browser for %s',
    (combo) => {
      expect(reservedKeyOwner(press(combo))).toBe('the browser');
    },
  );

  // ReservedKeys contract: the owners are checked in order, so Ctrl+T, Ctrl+W and Ctrl+N name Claude Code
  it.each(['Ctrl+KeyT', 'Ctrl+KeyW', 'Ctrl+KeyN'])('gives Claude Code, not the browser, for %s', (combo) => {
    expect(reservedKeyOwner(press(combo))).toBe('Claude Code');
  });

  // ReservedKeys contract: the keys are physical keys, whatever character the layout types
  it('matches the physical key, not the typed character', () => {
    expect(reservedKeyOwner(press('Ctrl+KeyT', 'z'))).toBe('Claude Code');
    expect(reservedKeyOwner(press('Alt+KeyB', '∫'))).toBe('Claude Code');
    expect(reservedKeyOwner(press('Alt+KeyK', 'b'))).toBeNull();
  });

  // ReservedKeys contract: a combination no owner lists gives null
  it.each(['Alt+KeyK', 'Alt+KeyL', 'Alt+Shift+KeyK', 'Ctrl+Alt+KeyK', 'Alt+Digit1', 'Alt+F5', 'Ctrl+F5', 'Alt+ArrowUp', 'Alt+Enter'])('gives no owner for %s', (combo) => {
    expect(reservedKeyOwner(press(combo))).toBeNull();
  });
});

describe('reservedKeyOwner on macOS', () => {
  beforeEach(() => {
    vi.stubGlobal('navigator', { platform: 'MacIntel' });
  });

  const BROWSER_LETTERS = ['T', 'N', 'L', 'R', 'D', 'F', 'G', 'P', 'S', 'O', 'Y'];

  // plan-macos_support/REQ-56, ReservedKeys table on macOS: the Claude Code list is the one of Linux
  it.each(['Ctrl+KeyK', 'Ctrl+KeyT', 'Ctrl+KeyW', 'Alt+KeyB', 'Alt+KeyV', 'Ctrl+Enter', 'Ctrl+Shift+Minus'])('gives Claude Code for %s', (combo) => {
    expect(reservedKeyOwner(press(combo))).toBe('Claude Code');
  });

  // plan-macos_support/REQ-52, REQ-56, ReservedKeys table on macOS: Cmd with a letter the browser does not keep, alone, belongs to macOS
  it.each(LETTERS.filter((letter) => !BROWSER_LETTERS.includes(letter)))('gives macOS for Cmd+%s', (letter) => {
    expect(reservedKeyOwner(press(`Meta+Key${letter}`))).toBe('macOS');
  });

  // plan-macos_support/REQ-52, REQ-56, ReservedKeys table on macOS: the other keys of macOS
  it.each([
    'Meta+Tab',
    'Meta+Shift+Tab',
    'Meta+Backquote',
    'Meta+Comma',
    'Meta+Space',
    'Alt+Meta+Space',
    'Alt+Meta+KeyH',
    'Alt+Meta+KeyM',
    'Alt+Meta+KeyD',
    'Alt+Meta+Escape',
    'Shift+Meta+KeyQ',
    'Shift+Meta+KeyZ',
    'Shift+Meta+Digit3',
    'Shift+Meta+Digit4',
    'Shift+Meta+Digit5',
    'Shift+Meta+Slash',
    'Ctrl+Meta+KeyQ',
    'Ctrl+Meta+KeyF',
    'Ctrl+Meta+KeyD',
    'Ctrl+Meta+Space',
    'Ctrl+Shift+Meta+Digit3',
    'Ctrl+Shift+Meta+Digit4',
    'Ctrl+Shift+Meta+Digit5',
    'Ctrl+ArrowUp',
    'Ctrl+ArrowDown',
    'Ctrl+ArrowLeft',
    'Ctrl+ArrowRight',
    'Ctrl+Shift+ArrowLeft',
    'Ctrl+Space',
    'Ctrl+Alt+Space',
  ])('gives macOS for %s', (combo) => {
    expect(reservedKeyOwner(press(combo))).toBe('macOS');
  });

  // plan-macos_support/REQ-53, REQ-56, ReservedKeys table on macOS: the keys the browser keeps
  it.each([
    ...BROWSER_LETTERS.map((letter) => `Meta+Key${letter}`),
    ...[1, 5, 9].map((digit) => `Meta+Digit${digit}`),
    'Shift+Meta+KeyT',
    'Shift+Meta+KeyN',
    'Shift+Meta+KeyW',
    'Meta+BracketLeft',
    'Meta+BracketRight',
    'Alt+Meta+ArrowLeft',
    'Alt+Meta+ArrowRight',
    'Alt+Meta+KeyI',
    'Alt+Meta+KeyJ',
    'Alt+Meta+KeyC',
    'Alt+Meta+KeyU',
  ])('gives the browser for %s', (combo) => {
    expect(reservedKeyOwner(press(combo))).toBe('the browser');
  });

  // ReservedKeys contract on macOS: a Cmd press no owner lists has no owner (⌘0 included), and the GNOME list does not apply
  it.each(['Meta+Digit0', 'Ctrl+Meta+KeyN', 'Ctrl+Meta+KeyK', 'Ctrl+Shift+Meta+KeyQ', 'Shift+Meta+KeyF', 'Shift+Meta+KeyK', 'Alt+Meta+KeyK', 'Meta+Equal', 'Alt+Tab', 'Alt+F4', 'Ctrl+Alt+KeyT'])(
    'gives no owner for %s',
    (combo) => {
      expect(reservedKeyOwner(press(combo))).toBeNull();
    },
  );

  // ReservedKeys contract: the keys are physical keys on macOS too
  it('matches the physical key, not the typed character', () => {
    expect(reservedKeyOwner(press('Meta+KeyH', 'ì'))).toBe('macOS');
    expect(reservedKeyOwner(press('Meta+KeyK', 'h'))).toBe('macOS');
    expect(reservedKeyOwner(press('Ctrl+Meta+KeyK', 'q'))).toBeNull();
  });
});
