// @vitest-environment jsdom
// Tests of plan-remote_access, batch remote-use: WakeSignal spec.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, rerenderLast, unmountAll } from '../settings/settings-test-support';
import type { AccessKind } from './access-kind';
import { onWake, useWakeSignal } from './wake-signal';

let visibility: DocumentVisibilityState;
let unsubscribe: () => void;
const listener = vi.fn();

function Page({ kind }: { kind: AccessKind | null }) {
  useWakeSignal(kind);
  return null;
}

function show(state: DocumentVisibilityState): void {
  visibility = state;
  document.dispatchEvent(new Event('visibilitychange'));
}

function hideFor(ms: number): void {
  show('hidden');
  vi.advanceTimersByTime(ms);
  show('visible');
}

const pageShow = (persisted: boolean) => window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted }));
const online = () => window.dispatchEvent(new Event('online'));

function everyCause(): void {
  hideFor(60_000);
  pageShow(true);
  online();
}

beforeEach(() => {
  vi.useFakeTimers();
  visibility = 'visible';
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => visibility === 'hidden');
  listener.mockReset();
  unsubscribe = onWake(listener);
});

afterEach(() => {
  unsubscribe();
  unmountAll();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('WakeSignal', () => {
  // plan-remote_access/REQ-36
  it.each([
    [4_999, 0],
    [5_000, 1],
    [600_000, 1],
  ])('after %i ms hidden, the return of the page fires it %i times', (ms, times) => {
    mount(<Page kind="remote" />);
    hideFor(ms);
    expect(listener).toHaveBeenCalledTimes(times);
  });

  // plan-remote_access/REQ-36
  it('does not add up two short times hidden, and fires nothing while the page is hidden', () => {
    mount(<Page kind="remote" />);
    hideFor(3_000);
    hideFor(3_000);
    show('hidden');
    vi.advanceTimersByTime(60_000);
    expect(listener).not.toHaveBeenCalled();
  });

  // plan-remote_access/REQ-36
  it('fires when the browser restores the page from its cache, not at a normal load', () => {
    mount(<Page kind="remote" />);
    pageShow(false);
    expect(listener).not.toHaveBeenCalled();
    pageShow(true);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  // plan-remote_access/REQ-36
  it('fires when the network returns', () => {
    mount(<Page kind="remote" />);
    online();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  // decision "Remote client only"
  it.each([['local' as const], [null]])('never fires with the kind %s', (kind) => {
    mount(<Page kind={kind} />);
    everyCause();
    expect(listener).not.toHaveBeenCalled();
  });

  // spec WakeSignal: active while the page is mounted and the kind is remote
  it('starts when the kind becomes remote, and ends with the page', () => {
    mount(<Page kind={null} />);
    rerenderLast(<Page kind="remote" />);
    online();
    expect(listener).toHaveBeenCalledTimes(1);
    unmountAll();
    everyCause();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  // spec WakeSignal: onWake
  it('calls each listener until it unsubscribes', () => {
    mount(<Page kind="remote" />);
    const other = vi.fn();
    const stop = onWake(other);
    online();
    stop();
    online();
    expect(other).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
