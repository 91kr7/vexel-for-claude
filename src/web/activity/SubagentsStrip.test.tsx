// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { mount, run, unmountAll } from '../settings/settings-test-support';
import { SubagentsStrip } from './SubagentsStrip';

afterEach(unmountAll);

describe('SubagentsStrip', () => {
  // plan-unified_ui/REQ-63
  it.each([false, true])('is named "Subagents", with "Show" for the eye only, and tells assistive technologies that the sheet is open: %s', (open) => {
    const button = mount(<SubagentsStrip open={open} onOpen={() => {}} />).querySelector('button')!;
    expect(button.getAttribute('aria-expanded')).toBe(String(open));
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
    const spoken = button.cloneNode(true) as HTMLElement;
    for (const hidden of spoken.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
    expect(button.getAttribute('aria-label') ?? spoken.textContent).toBe('Subagents');
  });

  // The sheet gives the focus back to the element that had it
  it('takes the focus before it opens the sheet', () => {
    const focusedAtOpen: (Element | null)[] = [];
    const button = mount(<SubagentsStrip open={false} onOpen={() => focusedAtOpen.push(document.activeElement)} />).querySelector('button')!;
    run(() => button.click());
    expect(focusedAtOpen).toEqual([button]);
  });
});
