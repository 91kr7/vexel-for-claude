// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mount, run, unmountAll } from '../settings/settings-test-support';
import { ProjectRemoveButton } from './ProjectRemoveButton';

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Presses the entry of `/work/web-dashboard`, with the given answer of the server. */
async function press(answer: () => Promise<Response>) {
  const fetch = vi.fn(answer);
  vi.stubGlobal('fetch', fetch);
  const onFailedChange = vi.fn<(failed: boolean) => void>();
  const host = mount(<ProjectRemoveButton folder="/work/web-dashboard" onFailedChange={onFailedChange} />);
  const button = host.querySelector('button')!;
  expect(button.textContent?.trim()).toBe('Remove from the list');
  run(() => button.click());
  await settle();
  return { fetch, failures: onFailedChange.mock.calls.flat() };
}

describe('ProjectRemoveButton', () => {
  // plan-project_list_actions/REQ-13, plan-unified_ui/REQ-41: at once, with no confirmation
  it('a press sends POST /api/projects/remove with { folder } at once, and a 204 reports no failure', async () => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    const { fetch, failures } = await press(async () => new Response(null, { status: 204 }));
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/projects/remove');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ folder: '/work/web-dashboard' });
    expect(confirm).not.toHaveBeenCalled();
    expect(document.querySelector('[role="dialog"], [role="alertdialog"]')).toBeNull();
    expect(failures).toEqual([false]);
  });

  // plan-project_list_actions/REQ-22: ProjectList.test.tsx checks each kind of failure up to the message
  it('reports a failure after the start of the request', async () => {
    const { failures } = await press(() => Promise.reject(new TypeError('Failed to fetch')));
    expect(failures).toEqual([false, true]);
  });
});
