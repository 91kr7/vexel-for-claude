// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { keydown, mount, run, unmountAll } from '../settings/settings-test-support';
import { ActionMenu, MenuItem, MenuRow } from './ActionMenu';

afterEach(unmountAll);

const item = (name: string) => [...document.querySelectorAll('button')].find((button) => button.textContent === name)!;
const focused = () => document.activeElement?.textContent;

function openMenu() {
  const opener = document.createElement('button');
  document.body.append(opener);
  const buttonRef = { current: opener };
  const calls: string[] = [];
  mount(
    <ActionMenu title="billing-api" buttonRef={buttonRef} onClose={() => calls.push('close')}>
      <MenuItem disabled onChoose={() => calls.push('off')}>
        Off
      </MenuItem>
      <MenuItem onChoose={() => calls.push(document.activeElement === opener ? 'first, focus on the opener' : 'first')}>First</MenuItem>
      <MenuItem busy onChoose={() => calls.push('busy')}>
        Busy
      </MenuItem>
      <MenuRow label="Text size">13</MenuRow>
      <MenuItem onChoose={() => calls.push('last')}>Last</MenuItem>
    </ActionMenu>,
  );
  return calls;
}

describe('ActionMenu', () => {
  // plan-unified_ui/REQ-88, ActionMenu "Keyboard": the first enabled button takes the focus; the arrows wrap and skip what is disabled or busy
  it('moves the focus over the enabled items with the arrows, Home and End', () => {
    openMenu();
    expect(focused()).toBe('First');
    const steps = [
      ['ArrowDown', 'Last'],
      ['ArrowDown', 'First'],
      ['ArrowUp', 'Last'],
      ['Home', 'First'],
      ['End', 'Last'],
    ] as const;
    for (const [key, name] of steps) {
      expect(keydown(document.activeElement!, key).defaultPrevented).toBe(true);
      expect(focused()).toBe(name);
    }
  });

  // ActionMenu "Contract": a choice closes the menu, gives the focus back, then runs
  it('closes, gives the focus to its button, then runs the action', () => {
    const calls = openMenu();
    run(() => item('First').click());
    expect(calls).toEqual(['close', 'first, focus on the opener']);
  });

  it('runs nothing for a disabled or busy item, and marks the busy one', () => {
    const calls = openMenu();
    run(() => item('Off').click());
    run(() => item('Busy').click());
    expect(calls).toEqual([]);
    expect(item('Busy').getAttribute('aria-busy')).toBe('true');
    expect(item('First').hasAttribute('aria-busy')).toBe(false);
  });

  it('asks to close on Esc', () => {
    const calls = openMenu();
    keydown(document.activeElement!, 'Escape');
    expect(calls).toEqual(['close']);
  });
});
