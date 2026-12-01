import { isMacPage } from './page-platform';
import type { KeyPress } from './shortcut-map';

export type ReservedKeyOwner = 'Claude Code' | 'the desktop' | 'the browser' | 'macOS';

type Modifiers =
  | 'Ctrl'
  | 'Alt'
  | 'Ctrl+Shift'
  | 'Alt+Shift'
  | 'Ctrl+Alt'
  | 'Ctrl+Alt+Shift'
  | 'Meta'
  | 'Shift+Meta'
  | 'Alt+Meta'
  | 'Ctrl+Meta'
  | 'Ctrl+Shift+Meta';

function modifiersOf(press: KeyPress): string {
  return [press.ctrlKey && 'Ctrl', press.altKey && 'Alt', press.shiftKey && 'Shift', press.metaKey && 'Meta'].filter(Boolean).join('+');
}

const is = (press: KeyPress, modifiers: Modifiers, codes: readonly string[]) =>
  modifiersOf(press) === modifiers && press.code !== undefined && codes.includes(press.code);

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((letter) => `Key${letter}`);
const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const MAC_BROWSER_DIGITS = [...'123456789'].map((digit) => `Digit${digit}`);

type Owner = { owner: ReservedKeyOwner; owns: (press: KeyPress) => boolean };

const CLAUDE_CODE: Owner = {
  owner: 'Claude Code',
  owns: (press) =>
    is(press, 'Ctrl', LETTERS) ||
    is(press, 'Alt', ['KeyB', 'KeyD', 'KeyF', 'KeyO', 'KeyP', 'KeyT', 'KeyY', 'KeyM', 'KeyV']) ||
    is(press, 'Ctrl', ['Enter']) ||
    is(press, 'Ctrl+Shift', ['Minus']),
};

const OWNERS: readonly Owner[] = [
  CLAUDE_CODE,
  {
    owner: 'the desktop',
    owns: (press) =>
      press.metaKey ||
      is(press, 'Alt', ['Tab', 'F1', 'F2', 'F4', 'F7', 'F8', 'F10', 'Space']) ||
      is(press, 'Alt+Shift', ['Tab']) ||
      is(press, 'Ctrl+Alt', ARROWS) ||
      is(press, 'Ctrl+Alt+Shift', ARROWS) ||
      is(press, 'Ctrl+Alt', ['KeyT', 'Delete']),
  },
  {
    owner: 'the browser',
    owns: (press) =>
      is(press, 'Ctrl+Shift', ['KeyT', 'KeyN', 'KeyW', 'Tab']) || is(press, 'Ctrl', ['Tab', 'PageUp', 'PageDown']),
  },
];

const MAC_BROWSER_LETTERS = [...'TNLRDFGPSOY'].map((letter) => `Key${letter}`);
const MAC_SYSTEM_LETTERS = LETTERS.filter((letter) => !MAC_BROWSER_LETTERS.includes(letter));

const MAC_OWNERS: readonly Owner[] = [
  CLAUDE_CODE,
  {
    owner: 'macOS',
    owns: (press) =>
      is(press, 'Meta', [...MAC_SYSTEM_LETTERS, 'Tab', 'Backquote', 'Comma', 'Space']) ||
      is(press, 'Shift+Meta', ['Tab', 'KeyQ', 'KeyZ', 'Digit3', 'Digit4', 'Digit5', 'Slash']) ||
      is(press, 'Alt+Meta', ['Space', 'KeyH', 'KeyM', 'KeyD', 'Escape']) ||
      is(press, 'Ctrl+Meta', ['KeyQ', 'KeyF', 'KeyD', 'Space']) ||
      is(press, 'Ctrl+Shift+Meta', ['Digit3', 'Digit4', 'Digit5']) ||
      is(press, 'Ctrl', [...ARROWS, 'Space']) ||
      is(press, 'Ctrl+Shift', ARROWS) ||
      is(press, 'Ctrl+Alt', ['Space']),
  },
  {
    owner: 'the browser',
    owns: (press) =>
      is(press, 'Meta', [...MAC_BROWSER_LETTERS, ...MAC_BROWSER_DIGITS, 'BracketLeft', 'BracketRight']) ||
      is(press, 'Shift+Meta', ['KeyT', 'KeyN', 'KeyW']) ||
      is(press, 'Alt+Meta', ['ArrowLeft', 'ArrowRight', 'KeyI', 'KeyJ', 'KeyC', 'KeyU']),
  },
];

export function reservedKeyOwner(press: KeyPress): ReservedKeyOwner | null {
  return (isMacPage() ? MAC_OWNERS : OWNERS).find(({ owns }) => owns(press))?.owner ?? null;
}
