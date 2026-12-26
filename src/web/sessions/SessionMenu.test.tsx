// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { INSTALLED_APP_QUERY, useInstalledAppRule } from '../remote/installed-app';
import { mount, run, unmountAll } from '../settings/settings-test-support';
import { useSessionCommand } from '../shortcut-channel';
import { SessionMenu } from './SessionMenu';

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
});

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

/** The page runs as the installed app of a remote client. */
function inInstalledApp(): void {
  vi.stubGlobal('matchMedia', (query: string) => Object.assign(new EventTarget(), { matches: query === INSTALLED_APP_QUERY }));
  const Rule = () => {
    useInstalledAppRule('remote');
    return null;
  };
  mount(<Rule />);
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
  it('on a phone also shows the label, the path, "Git changes", the text size, the tokens and the cost', () => {
    const parts = { onToggleGit: vi.fn(), textSize: <span>13 px</span> };
    open({ stopping: false, phoneParts: parts });
    expect(entries()).toEqual(['Git changes', 'Rename session', 'Terminate session']);
    for (const shown of [session.label, session.folder, '13 px', '10k', '$1.27']) expect(menu().textContent).toContain(shown);
    choose('Git changes');
    expect(parts.onToggleGit).toHaveBeenCalledTimes(1);
  });

  it('on a phone has no "Git changes" without a repository and no figures row without usage', () => {
    open({ session: { ...session, usage: undefined }, phoneParts: {} });
    expect(entries()).toEqual(['Rename session']);
    expect(menu().textContent).not.toContain('Tokens and cost');
  });

  // plan-unified_ui/REQ-16, REQ-63, REQ-98, REQ-99, decision "Order of the menu on the phone"
  it('on a phone gives "Interrupt", "Search", "Subagents" and, in the installed app, "Reload" at their places', () => {
    const parts = { onInterrupt: vi.fn(), onSearch: vi.fn(), onToggleGit: vi.fn(), onOpenSubagents: vi.fn() };
    inInstalledApp();
    open({ stopping: false, phoneParts: parts });
    expect(entries()).toEqual(['Interrupt', 'Search', 'Git changes', 'Subagents', 'Reload', 'Rename session', 'Terminate session']);
    const calls = () => [parts.onInterrupt, parts.onSearch, parts.onOpenSubagents].map((part) => part.mock.calls.length);
    choose('Interrupt');
    expect(calls()).toEqual([1, 0, 0]);
    run(() => opener().click());
    choose('Search');
    expect(calls()).toEqual([1, 1, 0]);
    run(() => opener().click());
    choose('Subagents');
    expect(calls()).toEqual([1, 1, 1]);
  });

  it('in the installed app gives an external session "Subagents", "Reload" and "Rename session" on a phone, and no "Reload" on the PC interface', () => {
    inInstalledApp();
    open({ phoneParts: { onOpenSubagents: vi.fn() } });
    expect(entries()).toEqual(['Subagents', 'Reload', 'Rename session']);
    unmountAll();
    inInstalledApp();
    open();
    expect(entries()).toEqual(['Rename session']);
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
    open(phone ? { phoneParts: {} } : {});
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
