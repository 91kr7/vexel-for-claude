// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, run, unmountAll } from '../settings/settings-test-support';
import { useSessionCommand } from '../shortcut-channel';
import { SessionMenu } from './SessionMenu';

afterEach(unmountAll);

const session = {
  folder: '/home/dev/projects/billing-api',
  label: 'Add the cart',
  state: 'idle' as const,
  usage: { tokens: { input: 1_000, output: 2_000, cacheWrite: 3_000, cacheRead: 4_000 }, cost: { usd: 1.27, incomplete: false } },
};
const opener = () => document.querySelector<HTMLButtonElement>('button[aria-label="More actions"]')!;
const menu = () => document.querySelector<HTMLElement>('[role="dialog"]')!;
const entries = () => [...menu().querySelectorAll('button')].map((button) => button.getAttribute('aria-label') ?? button.textContent).filter((name) => name !== 'Close (Esc)');
const choose = (name: string) => run(() => [...menu().querySelectorAll('button')].find((button) => button.textContent === name)!.click());

function open(props: Partial<Parameters<typeof SessionMenu>[0]> = {}) {
  mount(<SessionMenu sessionId="s1" session={session} {...props} />);
  run(() => opener().click());
}

describe('SessionMenu', () => {
  // plan-unified_ui/REQ-48, REQ-49: rename for every session, terminate only for a hosted one that has not ended
  it.each<[string, Partial<Parameters<typeof SessionMenu>[0]>, string[]]>([
    ['a hosted session', { stopping: false }, ['Rename session', 'Terminate session']],
    ['an ended hosted session', { stopping: false, session: { ...session, state: 'ended' } }, ['Rename session']],
    ['an external session', {}, ['Rename session']],
  ])('on the PC gives %s its entries', (_name, props, names) => {
    open(props);
    expect(entries()).toEqual(names);
  });

  // plan-unified_ui/REQ-50: the phone menu holds what the phone header does not show
  it('on a phone also shows the label, the path, "Git changes", "Subagents", the text size, the tokens and the cost', () => {
    const parts = { onToggleGit: vi.fn(), onToggleSubagents: vi.fn(), textSize: <span>13 px</span> };
    open({ stopping: false, phoneParts: parts });
    expect(entries()).toEqual(['Git changes', 'Subagents', 'Rename session', 'Terminate session']);
    for (const shown of [session.label, session.folder, '13 px', '10k', '$1.27']) expect(menu().textContent).toContain(shown);
    choose('Git changes');
    expect(parts.onToggleGit).toHaveBeenCalledTimes(1);
    expect(parts.onToggleSubagents).not.toHaveBeenCalled();
  });

  it('on a phone has no "Git changes" without a repository and no figures row without usage', () => {
    open({ session: { ...session, usage: undefined }, phoneParts: { onToggleSubagents: () => {} } });
    expect(entries()).toEqual(['Subagents', 'Rename session']);
    expect(menu().textContent).not.toContain('Tokens and cost');
  });

  // SessionMenu "Actions": on the PC the editor of the card opens; with no card, or on a phone, the window does
  it.each<[string, boolean, boolean, boolean]>([
    ['on the PC with the card on screen', true, false, false],
    ['on the PC with no card on screen', false, false, true],
    ['on a phone', true, true, true],
  ])('"Rename session" %s', (_name, card, phone, window) => {
    const editCard = vi.fn();
    const Card = () => {
      useSessionCommand('rename', editCard);
      return null;
    };
    if (card) mount(<Card />);
    open(phone ? { phoneParts: { onToggleSubagents: () => {} } } : {});
    choose('Rename session');
    expect(document.querySelectorAll('input[aria-label="Session Name"]')).toHaveLength(window ? 1 : 0);
    expect(editCard).toHaveBeenCalledTimes(window ? 0 : 1);
  });

  // plan-unified_ui/REQ-49: the state of a running stop stays visible with the menu closed
  it('is busy while the stop runs', () => {
    mount(<SessionMenu sessionId="s1" session={session} stopping />);
    expect(opener().getAttribute('aria-busy')).toBe('true');
  });

  it('disables "Rename session" when the session is not known yet', () => {
    open({ session: undefined, stopping: false });
    expect([...menu().querySelectorAll('button')].find((button) => button.textContent === 'Rename session')!.disabled).toBe(true);
  });
});
