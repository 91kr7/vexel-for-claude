// @vitest-environment jsdom
// plan-unified_ui, batch session-list: the list with a filter, and the shortcuts of the open session that the filter hides.
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keydown, mount, rerenderLast, run, unmountAll } from '../settings/settings-test-support';
import { type SessionCommand, sendSessionCommand } from '../shortcut-channel';
import type { SessionState, SessionSummary } from './live-session-store';
import type { SessionFilter } from './session-filter';
import { SessionList } from './SessionList';

const request = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', request);
  // jsdom has no layout, so it has no scrollIntoView.
  Element.prototype.scrollIntoView = () => {};
});

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

const session = (id: string, state: SessionState, extra: Partial<SessionSummary> = {}): SessionSummary => ({
  id,
  folder: `/home/dev/${id}`,
  label: `Label of ${id}`,
  state,
  lastActivity: '2026-12-26T10:00:00.000Z',
  ...extra,
});

const SESSIONS = [
  session('ask', 'needs_input'),
  session('ext-ask', 'needs_input', { external: true, favorite: true }),
  session('work-1', 'working'),
  session('idle', 'idle', { favorite: true }),
  session('work-2', 'working', { favorite: true }),
  session('ext-work', 'working', { external: true }),
  session('gone', 'ended', { resumable: true }),
];
/** Not the order of the last activity, so a filter that loses the order shows. */
const ORDER = { 'needs-input': ['ext-ask', 'ask'], running: ['work-2', 'idle', 'work-1'] };

type Props = Partial<ComponentProps<typeof SessionList>>;
const list = (props: Props) => <SessionList sessions={SESSIONS} openSessionId={null} onOpen={() => {}} order={ORDER} {...props} />;

const folderOf = (item: Element) => item.querySelector('[title^="/home/dev/"]')?.getAttribute('title')?.slice('/home/dev/'.length);
const items = () => [...document.querySelectorAll('li')];
const itemOf = (id: string) => items().find((item) => folderOf(item) === id);
/** The groups shown: each heading with its sessions. */
const groups = () => [...document.querySelectorAll('h2')].map((h2) => [h2.textContent, [...h2.parentElement!.querySelectorAll('li')].map(folderOf)]);
const send = (command: SessionCommand) => run(() => void sendSessionCommand(command));
const field = () => document.querySelector<HTMLInputElement>('input[aria-label="Session Name"]');
const write = (value: string) =>
  run(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field(), value);
    field()!.dispatchEvent(new Event('input', { bubbles: true }));
  });
const dialog = () => document.querySelector('[role="dialog"], [role="alertdialog"], dialog');
const requests = () => request.mock.calls.map(([url, init]) => [url, init?.method]);

describe('SessionList with a filter', () => {
  // plan-unified_ui/REQ-24: the groups and their order stay, a group with no session goes
  it.each<[SessionFilter, [string, string[]][]]>([
    ['all', [['Needs Input', ['ext-ask', 'ask']], ['Running', ['work-2', 'idle', 'work-1']], ['In Other Terminals', ['ext-work']], ['Ended', ['gone']]]],
    ['needs-input', [['Needs Input', ['ext-ask', 'ask']]]],
    ['running', [['Running', ['work-2', 'work-1']], ['In Other Terminals', ['ext-work']]]],
    ['favorites', [['Needs Input', ['ext-ask']], ['Running', ['work-2', 'idle']]]],
  ])('"%s" shows its sessions in their groups and in the saved order', (filter, expected) => {
    mount(list({ filter }));
    expect(groups()).toEqual(expected);
  });

  // plan-unified_ui/REQ-25
  it('says "No sessions here." when only the filter is empty, "No sessions." when the list is', () => {
    const host = mount(list({ sessions: [session('idle', 'idle')], filter: 'favorites' }));
    expect(host.textContent).toBe('No sessions here.');
    rerenderLast(list({ sessions: [], filter: 'favorites' }));
    expect(host.textContent).not.toContain('No sessions here.');
  });

  // plan-unified_ui/REQ-34
  it.each<[SessionFilter, string]>([
    ['all', 'true'],
    ['needs-input', 'false'],
    ['running', 'false'],
    ['favorites', 'false'],
  ])('with "%s" the entries have draggable=%s', (filter, draggable) => {
    mount(list({ filter }));
    expect(items().length).toBeGreaterThan(0);
    expect(new Set(items().map((item) => item.getAttribute('draggable')))).toEqual(new Set([draggable]));
  });

  // SessionList "Shows": the typed name is not lost when the session leaves the filter
  it('keeps a card in edit that leaves the filter, until the edit ends', () => {
    mount(list({ filter: 'running' }));
    run(() => itemOf('work-1')!.querySelector<HTMLButtonElement>('button[aria-label="Rename"]')!.click());
    write('Half typed');
    const idleNow = SESSIONS.map((entry) => (entry.id === 'work-1' ? { ...entry, state: 'idle' as const } : entry));
    rerenderLast(list({ filter: 'running', sessions: idleNow }));
    expect(itemOf('work-1')?.contains(field())).toBe(true);
    expect(field()!.value).toBe('Half typed');
    keydown(field()!, 'Escape');
    expect(itemOf('work-1')).toBeUndefined();
    expect(request).not.toHaveBeenCalled();
  });
});

// plan-unified_ui/REQ-35
describe('SessionList, shortcuts when the filter hides the open session', () => {
  it('"rename" opens the rename window; with the card shown, the field of the card', () => {
    mount(list({ filter: 'favorites', openSessionId: 'work-1' }));
    send('rename');
    expect(dialog()?.contains(field())).toBe(true);
    expect(field()?.value).toBe('Label of work-1');
    unmountAll();
    mount(list({ filter: 'running', openSessionId: 'work-1' }));
    send('rename');
    expect(itemOf('work-1')?.contains(field())).toBe(true);
    expect(dialog()).toBeNull();
  });

  it.each<[string, SessionFilter]>([
    ['hidden', 'favorites'],
    ['shown', 'all'],
  ])('with the card %s, "dismiss" and "resume" send one request each', async (_name, filter) => {
    const onResumed = vi.fn<(id: string) => void>();
    request.mockImplementation((url) =>
      Promise.resolve(String(url).endsWith('/resume') ? Response.json({ id: 'new' }, { status: 201 }) : new Response(null, { status: 204 })),
    );
    mount(list({ filter, openSessionId: 'gone', onResumed }));
    expect(itemOf('gone') === undefined).toBe(filter === 'favorites');
    send('resume');
    send('resume');
    await vi.waitFor(() => expect(onResumed.mock.calls).toEqual([['new']]));
    expect(requests()).toEqual([['/api/sessions/gone/resume', 'POST']]);
    unmountAll();
    request.mockClear();
    mount(list({ filter, openSessionId: 'gone' }));
    send('dismiss');
    send('dismiss');
    await vi.waitFor(() => expect(requests()).toEqual([['/api/sessions/gone/dismiss', 'POST']]));
  });

  it.each<[SessionCommand, string]>([
    ['dismiss', 'Could not dismiss the session.'],
    ['resume', 'Could not resume the session.'],
  ])('a failed "%s" shows its error above the entries', async (command, error) => {
    request.mockResolvedValue(new Response(null, { status: 500 }));
    const host = mount(list({ filter: 'favorites', openSessionId: 'gone' }));
    send(command);
    await vi.waitFor(() => expect(host.textContent).toContain(error));
    expect(host.textContent!.indexOf(error)).toBeLessThan(host.textContent!.indexOf('Needs Input'));
  });

  it('"resume" of a conversation that runs elsewhere shows the warning, and sends nothing more', async () => {
    request.mockResolvedValue(Response.json({ error: 'running_elsewhere' }, { status: 409 }));
    mount(list({ filter: 'favorites', openSessionId: 'gone' }));
    send('resume');
    await vi.waitFor(() => expect(dialog()?.textContent).toContain('Resume Anyway'));
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('"resume" and "dismiss" do nothing for a hidden session that has not ended', () => {
    mount(list({ filter: 'favorites', openSessionId: 'work-1' }));
    send('dismiss');
    send('resume');
    expect(request).not.toHaveBeenCalled();
  });
});
