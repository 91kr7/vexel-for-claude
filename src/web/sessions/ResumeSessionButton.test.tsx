// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, run, unmountAll } from '../settings/settings-test-support';
import { ResumeSessionButton, useSessionResume } from './ResumeSessionButton';

const request = vi.fn<typeof fetch>();
const onResumed = vi.fn<(id: string) => void>();

function Host() {
  const resume = useSessionResume('s 1', onResumed);
  return (
    <>
      <ResumeSessionButton resume={resume} />
      <p>{resume.error}</p>
      {resume.warning}
    </>
  );
}

beforeEach(() => {
  vi.stubGlobal('fetch', request);
  mount(<Host />);
});

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

const answer = (status: number, body: object) => new Response(JSON.stringify(body), { status });
const buttonNamed = (name: string) => [...document.querySelectorAll('button')].find((button) => button.textContent?.trim() === name);
const press = (name: string) => run(() => buttonNamed(name)!.click());
const bodies = () => request.mock.calls.map(([url, init]) => [url, init?.method, init?.body]);

describe('ResumeSessionButton', () => {
  // plan-unified_ui/REQ-52: the request of "Resume" of the card; one at a time
  it('resumes the session once, and gives the new id', async () => {
    let reply = (_response: Response) => {};
    request.mockReturnValue(new Promise((resolve) => (reply = resolve)));
    press('Resume session');
    press('Resume session');
    expect(buttonNamed('Resume session')!.getAttribute('aria-busy')).toBe('true');
    reply(answer(201, { id: 'new' }));
    await vi.waitFor(() => expect(onResumed).toHaveBeenCalledWith('new'));
    expect(bodies()).toEqual([['/api/sessions/s%201/resume', 'POST', '{}']]);
  });

  it('asks before it resumes a session that runs elsewhere', async () => {
    request.mockResolvedValueOnce(answer(409, { error: 'running_elsewhere' })).mockResolvedValueOnce(answer(201, { id: 'new' }));
    press('Resume session');
    await vi.waitFor(() => expect(buttonNamed('Resume Anyway')).toBeDefined());
    expect(request).toHaveBeenCalledTimes(1);
    press('Resume Anyway');
    await vi.waitFor(() => expect(onResumed).toHaveBeenCalledWith('new'));
    expect(bodies()[1]?.[2]).toBe('{"force":true}');
  });

  it.each([
    [404, 'session_not_found', 'The session no longer exists.'],
    [404, 'folder_not_found', 'The project folder does not exist.'],
    [500, 'other', 'Could not resume the session.'],
  ])('after %i %s shows "%s"', async (status, error, message) => {
    request.mockResolvedValue(answer(status, { error }));
    press('Resume session');
    await vi.waitFor(() => expect(document.body.textContent).toContain(message));
    expect(onResumed).not.toHaveBeenCalled();
  });
});
