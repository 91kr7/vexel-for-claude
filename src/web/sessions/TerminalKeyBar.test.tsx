// @vitest-environment jsdom
// Tests of plan-remote_access, batch phone-screen, and plan-unified_ui, batch phone-writing: TerminalKeyBar.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, rerenderLast, run, unmountAll } from '../settings/settings-test-support';
import { TerminalKeyBar } from './TerminalKeyBar';

const LABELS = ['Esc', 'Tab', 'Enter', 'Send now', '↑', '↓', '←', '→', 'Ctrl+C'];
const TAP_DELAY_MS = 500;

const onKey = vi.fn();
const onAnswer = vi.fn();
let applicationMode: boolean;

const bar = (answers?: { list: number; options: string[] }) => (
  <TerminalKeyBar applicationCursorKeys={() => applicationMode} answers={answers} onAnswer={onAnswer} onKey={onKey} />
);
const buttonsOf = (host: HTMLElement) => [...host.querySelectorAll<HTMLButtonElement>('[role="group"][aria-label="Terminal Keys"] button')];
const labelsOf = (host: HTMLElement) => buttonsOf(host).map((button) => button.textContent);
const tap = (button: HTMLButtonElement) => run(() => button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })));
const pressWithKeyboard = (button: HTMLButtonElement) => run(() => button.click());

beforeEach(() => {
  vi.useFakeTimers();
  applicationMode = false;
  vi.clearAllMocks();
});

afterEach(() => {
  unmountAll();
  vi.useRealTimers();
});

describe('TerminalKeyBar', () => {
  // plan-remote_access/REQ-43, plan-unified_ui/REQ-66, REQ-104
  it('sends each key once, with the arrows in the cursor mode read at the tap', () => {
    const host = mount(bar());
    expect(labelsOf(host)).toEqual(LABELS);
    const tapAll = () => {
      onKey.mockClear();
      for (const button of buttonsOf(host)) tap(button);
      return onKey.mock.calls.map(([data]) => data as string);
    };
    expect(tapAll()).toEqual(['\x1b', '\t', '\r', '\x18\x13', '\x1b[A', '\x1b[B', '\x1b[D', '\x1b[C', '\x03']);
    applicationMode = true;
    expect(tapAll()).toEqual(['\x1b', '\t', '\r', '\x18\x13', '\x1bOA', '\x1bOB', '\x1bOD', '\x1bOC', '\x03']);
  });

  // plan-unified_ui/REQ-67, REQ-68
  it('has one key for each option first, named with its text, and they go with the request', () => {
    const long = `Yes, and always allow ${'x'.repeat(80)}`;
    const host = mount(bar({ list: 1, options: ['Yes', long, '', 'No'] }));
    expect(labelsOf(host)).toEqual(['1', '2', '3', '4', ...LABELS]);
    const names = buttonsOf(host).slice(0, 4).map((button) => button.getAttribute('aria-label'));
    expect([names[0], names[2], names[3]]).toEqual(['1, Yes', '3', '4, No']);
    expect(names[1]).toMatch(/^2, Yes, and always allow x+…$/);
    expect(names[1]!.length).toBeLessThanOrEqual('2, '.length + 60);

    vi.advanceTimersByTime(TAP_DELAY_MS);
    tap(buttonsOf(host)[3]!);
    expect(onAnswer.mock.calls).toEqual([[1, 4]]);
    expect(onKey).not.toHaveBeenCalled();

    rerenderLast(bar({ list: 2, options: ['Yes', 'No'] }));
    expect(labelsOf(host)).toEqual(['1', '2', ...LABELS]);
    rerenderLast(bar({ list: 3, options: [] }));
    expect(labelsOf(host), 'no option read').toEqual(['1', '2', '3', ...LABELS]);
    rerenderLast(bar());
    expect(labelsOf(host)).toEqual(LABELS);
  });

  // plan-unified_ui/REQ-68: a tap already on its way must not answer
  it('ignores a tap on an answer key for 500 ms after a new list and after an answer', () => {
    const options = ['Yes', 'No'];
    const host = mount(bar({ list: 1, options }));
    const tapYes = () => tap(buttonsOf(host)[0]!);
    tapYes();
    vi.advanceTimersByTime(TAP_DELAY_MS - 1);
    tapYes();
    expect(onAnswer, 'too early').not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    tapYes();
    tapYes();
    expect(onAnswer, 'a double tap answers once').toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(TAP_DELAY_MS);
    rerenderLast(bar({ list: 2, options }));
    tapYes();
    expect(onAnswer, 'another list with the same options').toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(TAP_DELAY_MS);
    tapYes();
    expect(onAnswer.mock.calls).toEqual([[1, 1], [2, 1]]);
  });

  // plan-unified_ui/REQ-88
  it('takes a keyboard press on an answer key, and a tap on the other keys, at once', () => {
    const host = mount(bar({ list: 1, options: ['Yes', 'No'] }));
    pressWithKeyboard(buttonsOf(host)[1]!);
    expect(onAnswer.mock.calls).toEqual([[1, 2]]);
    tap(buttonsOf(host)[2]!);
    expect(onKey.mock.calls).toEqual([['\x1b']]);
  });
});
