// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, run, unmountAll } from '../settings/settings-test-support';
import { RenameSessionDialog } from './RenameSessionDialog';

const request = vi.fn<typeof fetch>();
const onClose = vi.fn<() => void>();

beforeEach(() => {
  vi.stubGlobal('fetch', request);
  mount(<RenameSessionDialog sessionId="s 1" label="Old name" onClose={onClose} />);
});

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

const field = () => document.querySelector<HTMLInputElement>('input[aria-label="Session Name"]')!;
const press = (name: string) => run(() => [...document.querySelectorAll('button')].find((button) => button.textContent?.trim() === name)!.click());
const write = (value: string) =>
  run(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field(), value);
    field().dispatchEvent(new Event('input', { bubbles: true }));
  });

describe('RenameSessionDialog', () => {
  // plan-unified_ui/REQ-48: the field holds the name of the session, at most 200 characters, with the focus
  it('opens with the current name in the focused field', () => {
    expect(field().value).toBe('Old name');
    expect(field().maxLength).toBe(200);
    expect(document.activeElement).toBe(field());
  });

  it('sends the typed name as it is, then closes', async () => {
    request.mockResolvedValue(new Response(null, { status: 204 }));
    write(' New name ');
    press('Rename');
    await vi.waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(request).toHaveBeenCalledTimes(1);
    const [url, init] = request.mock.calls[0]!;
    expect([url, init?.method, init?.body]).toEqual(['/api/sessions/s%201/name', 'PUT', JSON.stringify({ name: ' New name ' })]);
  });

  it.each(['Rename', 'Cancel'])('"%s" with the same name closes with no request', (button) => {
    press(button);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(request).not.toHaveBeenCalled();
  });

  it.each<[string, () => Promise<Response>]>([
    ['a refused request', () => Promise.resolve(new Response(null, { status: 500 }))],
    ['a network error', () => Promise.reject(new TypeError('offline'))],
  ])('after %s shows the error and keeps the typed name', async (_name, answer) => {
    request.mockImplementation(answer);
    write('New name');
    press('Rename');
    await vi.waitFor(() => expect(document.body.textContent).toContain('Could not rename the session.'));
    expect(field().value).toBe('New name');
    expect(onClose).not.toHaveBeenCalled();
  });
});
