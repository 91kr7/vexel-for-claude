// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, run, unmountAll } from '../settings/settings-test-support';
import { sendSessionCommand } from '../shortcut-channel';
import type { SessionState } from './live-session-store';
import { StopSessionButton } from './StopSessionButton';

const request = vi.fn<typeof fetch>();
const onBusyChange = vi.fn<(busy: boolean) => void>();

beforeEach(() => {
  request.mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', request);
});

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

const show = (state: SessionState | undefined) => mount(<StopSessionButton sessionId="s 1" state={state} folderName="billing-api" onBusyChange={onBusyChange} />);
const terminate = () => run(() => void sendSessionCommand('stop'));
const confirmation = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
const press = (name: string) => run(() => [...confirmation()!.querySelectorAll('button')].find((button) => button.textContent === name)!.click());

describe('StopSessionButton', () => {
  // plan-unified_ui/REQ-49: it asks only when Claude is working
  it.each<SessionState | undefined>(['needs_input', 'idle', undefined])('stops at once when the state is %s', (state) => {
    show(state);
    terminate();
    expect(confirmation()).toBeNull();
    expect(request.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([['/api/sessions/s%201/stop', 'POST']]);
    expect(onBusyChange.mock.calls).toEqual([[true]]);
  });

  it('asks first when Claude is working, and stops after "Terminate"', () => {
    show('working');
    terminate();
    expect(confirmation()?.textContent).toContain('billing-api is still working.');
    expect(request).not.toHaveBeenCalled();
    press('Terminate');
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('sends nothing after "Cancel"', () => {
    show('working');
    terminate();
    press('Cancel');
    expect(request).not.toHaveBeenCalled();
    expect(onBusyChange).not.toHaveBeenCalled();
  });

  it('does nothing on an ended session', () => {
    show('ended');
    expect(sendSessionCommand('stop')).toBe(false);
    expect(request).not.toHaveBeenCalled();
  });

  it('sends one stop only while it runs', () => {
    show('idle');
    terminate();
    terminate();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('shows the error of a failed stop, and the next stop hides it', async () => {
    request.mockResolvedValueOnce(new Response(null, { status: 500 }));
    show('idle');
    terminate();
    await vi.waitFor(() => expect(document.body.textContent).toContain('Could not terminate the session.'));
    expect(onBusyChange.mock.calls).toEqual([[true], [false]]);
    terminate();
    expect(document.body.textContent).not.toContain('Could not terminate the session.');
    expect(request).toHaveBeenCalledTimes(2);
  });
});
