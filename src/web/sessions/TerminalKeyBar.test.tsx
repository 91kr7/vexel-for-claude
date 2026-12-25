// @vitest-environment jsdom
// Tests of plan-remote_access, batch phone-screen: TerminalKeyBar.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, run, unmountAll } from '../settings/settings-test-support';
import { TerminalKeyBar } from './TerminalKeyBar';

const LABELS = ['Esc', '←', '↑', '↓', '→', 'Ctrl+C'];

afterEach(unmountAll);

describe('TerminalKeyBar', () => {
  // plan-remote_access/REQ-43
  it('sends each key once, with the arrows in the cursor mode read at the tap', () => {
    const onKey = vi.fn();
    let applicationMode = false;
    const host = mount(<TerminalKeyBar applicationCursorKeys={() => applicationMode} onKey={onKey} />);
    const buttons = [...host.querySelectorAll<HTMLButtonElement>('[role="group"][aria-label="Terminal Keys"] button')];
    expect(buttons.map((button) => button.textContent)).toEqual(LABELS);
    const tapAll = () => {
      onKey.mockClear();
      for (const button of buttons) run(() => button.click());
      return onKey.mock.calls.map(([data]) => data as string);
    };
    expect(tapAll()).toEqual(['\x1b', '\x1b[D', '\x1b[A', '\x1b[B', '\x1b[C', '\x03']);
    applicationMode = true;
    expect(tapAll()).toEqual(['\x1b', '\x1bOD', '\x1bOA', '\x1bOB', '\x1bOC', '\x03']);
  });
});
