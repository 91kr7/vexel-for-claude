// @vitest-environment jsdom
// plan-unified_ui, batch session-list: what each filter selects and counts, and the row of filter buttons.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, run, unmountAll } from '../settings/settings-test-support';
import type { SessionState, SessionSummary } from './live-session-store';
import { type SessionFilter, matchesFilter } from './session-filter';
import { SessionFilterBar } from './SessionFilterBar';

afterEach(unmountAll);

const session = (id: string, state: SessionState, extra: Partial<SessionSummary> = {}): SessionSummary => ({
  id,
  folder: `/home/dev/${id}`,
  label: id,
  state,
  lastActivity: '2026-12-26T10:00:00.000Z',
  ...extra,
});

/** Every state, hosted and external: two ask, two work. Three have the star. */
const SESSIONS = [
  session('h-ask', 'needs_input'),
  session('h-work', 'working', { favorite: true }),
  session('h-idle', 'idle', { favorite: true }),
  session('h-ended', 'ended'),
  session('e-ask', 'needs_input', { external: true }),
  session('e-work', 'working', { external: true }),
  session('e-idle', 'idle', { external: true }),
  session('e-ended', 'ended', { external: true, favorite: true }),
];

const nameOf = (button: HTMLButtonElement) => button.getAttribute('aria-label') ?? button.textContent;
const buttons = (host: HTMLElement) => [...host.querySelectorAll('button')];

describe('matchesFilter', () => {
  // plan-unified_ui/REQ-23: by state, hosted and external, and an idle session is not in "Running"
  it.each<[SessionFilter, string[]]>([
    ['all', SESSIONS.map(({ id }) => id)],
    ['needs-input', ['h-ask', 'e-ask']],
    ['running', ['h-work', 'e-work']],
    ['favorites', ['h-work', 'h-idle', 'e-ended']],
  ])('"%s" selects %j', (filter, expected) => {
    expect(SESSIONS.filter((entry) => matchesFilter(entry, filter)).map(({ id }) => id)).toEqual(expected);
  });
});

describe('SessionFilterBar', () => {
  // plan-unified_ui/REQ-22: the counts cover the whole list, whatever filter is on
  it.each<[SessionFilter, string]>([
    ['all', 'All 8'],
    ['needs-input', 'Needs input 2'],
    ['running', 'Running 2'],
    ['favorites', 'Favorites'],
  ])('with "%s" chosen shows the same counts, and only "%s" as pressed', (filter, pressed) => {
    const host = mount(<SessionFilterBar sessions={SESSIONS} filter={filter} onChoose={() => {}} />);
    expect(host.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe('Filter Sessions');
    expect(buttons(host).map(nameOf)).toEqual(['All 8', 'Needs input 2', 'Running 2', 'Favorites']);
    expect(buttons(host).map((button) => button.getAttribute('aria-pressed'))).toEqual(buttons(host).map((button) => String(nameOf(button) === pressed)));
  });

  it('shows no count while the list loads, and 0 on an empty list', () => {
    expect(buttons(mount(<SessionFilterBar filter="all" onChoose={() => {}} />)).map(nameOf)).toEqual(['All', 'Needs input', 'Running', 'Favorites']);
    expect(buttons(mount(<SessionFilterBar sessions={[]} filter="all" onChoose={() => {}} />)).map(nameOf)).toEqual(['All 0', 'Needs input 0', 'Running 0', 'Favorites']);
  });

  it('gives the pressed filter to onChoose, once', () => {
    const onChoose = vi.fn<(filter: SessionFilter) => void>();
    const host = mount(<SessionFilterBar sessions={SESSIONS} filter="all" onChoose={onChoose} />);
    for (const button of buttons(host).reverse()) run(() => button.click());
    expect(onChoose.mock.calls).toEqual([['favorites'], ['running'], ['needs-input'], ['all']]);
  });
});
