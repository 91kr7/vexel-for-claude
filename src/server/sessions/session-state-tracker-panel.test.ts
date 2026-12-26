// Tests of plan-unified_ui, batch one-place-to-write: the open panel of SessionStateTracker, with a screen that the test sets.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionStateTracker, type SessionSummary } from './session-state-tracker.js';

const SECOND_LOOK_MS = 250;

let tracker: SessionStateTracker;
let shown: boolean;
let screenChanges: () => void;
let exit: () => void;
let changes: [cause: string, openPanel: true | undefined][];

const summary = () => tracker.get('s1')!;
const pass = (ms: number) => vi.advanceTimersByTime(ms);
const showPanel = (panel: boolean) => {
  shown = panel;
  screenChanges();
};

beforeEach(() => {
  vi.useFakeTimers();
  tracker = new SessionStateTracker();
  shown = false;
  changes = [];
  tracker.track({
    id: 's1',
    cwd: '/home/dev/shop',
    onExit: (listener) => (exit = listener),
    onScreenChange: (listener) => (screenChanges = listener),
    showsAnswerList: () => shown,
  });
  tracker.onChange(({ openPanel }, cause) => changes.push([cause.type, openPanel]));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the open panel', () => {
  // plan-unified_ui/REQ-75, decisions "When the server looks" and "A panel is no request"
  it('shows at the first look and changes nothing else, and only a change of it is notified', () => {
    const before: SessionSummary = summary();
    pass(1000);
    screenChanges();
    expect(changes, 'no panel').toEqual([]);
    showPanel(true);
    screenChanges();
    expect(summary()).toEqual({ ...before, openPanel: true });
    expect(changes).toEqual([['panel', true]]);
  });

  // plan-unified_ui/REQ-101
  it('goes when a second look finds none either', () => {
    showPanel(true);
    showPanel(false);
    pass(SECOND_LOOK_MS - 1);
    expect(summary().openPanel, 'one look is not enough').toBe(true);
    pass(1);
    expect(summary()).not.toHaveProperty('openPanel');
    expect(changes).toEqual([['panel', true], ['panel', undefined]]);
  });

  // plan-unified_ui/REQ-75: a screen that is drawn again
  it.each([true, false])('stays when only one look misses it (a screen change says that it is back: %s)', (told) => {
    showPanel(true);
    showPanel(false);
    shown = true;
    if (told) screenChanges();
    pass(10 * SECOND_LOOK_MS);
    expect(summary().openPanel).toBe(true);
    expect(changes).toEqual([['panel', true]]);
  });

  // send-hold: a request comes before a panel
  it('goes at once when a request opens, and does not show beside it', () => {
    showPanel(true);
    tracker.applyHookEvent('s1', { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
    expect(summary()).toHaveProperty('openRequest');
    expect(summary()).not.toHaveProperty('openPanel');
    screenChanges();
    expect(summary()).not.toHaveProperty('openPanel');
  });

  it('goes at once when the process ends, and no look brings it back', () => {
    showPanel(true);
    showPanel(false);
    exit();
    expect(summary()).not.toHaveProperty('openPanel');
    showPanel(true);
    pass(SECOND_LOOK_MS);
    expect(summary()).not.toHaveProperty('openPanel');
    expect(changes.map(([cause]) => cause)).toEqual(['panel', 'exit']);
  });
});
