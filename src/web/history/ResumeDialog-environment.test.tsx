// @vitest-environment jsdom
// ResumeDialog grouped by environment: plan-windows_native/REQ-71, REQ-74, REQ-77.
import { flushSync } from 'react-dom';
import { type Root, createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResumeDialog } from './ResumeDialog';

const session = (id: string, label: string, minute: number) => ({ id, label, lastActivity: `2026-12-09T10:${String(minute).padStart(2, '0')}:00.000Z`, runningElsewhere: false });

const GROUPS = [
  { folder: '/home/me/demo', available: true, environment: 'Ubuntu', sessions: [session('u1', 'Ubuntu work', 50)] },
  { folder: 'C:\\work\\app', available: true, environment: 'Windows', sessions: [session('w1', 'Windows work', 40)] },
  { folder: '', available: false, environment: 'Debian', stopped: true, sessions: [] },
];
const DEBIAN_GROUPS = [{ folder: '/home/me/demo', available: true, environment: 'Debian', sessions: [session('d1', 'Debian work', 30)] }];

interface Call {
  url: string;
  method: string;
}

const roots: Root[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) root.unmount();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

const settle = async () => {
  for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};
const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function stubFetch(debian: () => Promise<Response>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      calls.push({ url, method });
      if (url === '/api/past-sessions') return ok(GROUPS);
      if (url === '/api/past-sessions?environment=Debian') return debian();
      return ok({ id: 'resumed' }, 201);
    }),
  );
  return calls;
}

async function open(debian: () => Promise<Response> = async () => ok(DEBIAN_GROUPS)) {
  const calls = stubFetch(debian);
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  flushSync(() => root.render(<ResumeDialog onResumed={() => {}} onCancel={() => {}} />));
  await settle();
  return { calls };
}

const environmentSections = () => [...document.querySelectorAll<HTMLElement>('section.past-session-environment')];
const sectionOf = (name: string) => environmentSections().find((section) => section.getAttribute('aria-label') === name)!;
const buttonNamed = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === name);
const startDebian = () => buttonNamed('Start Debian and Load Its Sessions');

function search(text: string) {
  const input = document.querySelector<HTMLInputElement>('input[aria-label="Search Past Sessions"]')!;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  flushSync(() => {
    setter.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('ResumeDialog on a Windows backend', () => {
  it('groups the rows by environment, Windows first, each with its name as heading, above its folder sections', async () => {
    await open();
    expect(environmentSections().map((section) => section.querySelector('.section-label')?.textContent?.trim())).toEqual(['Windows', 'Ubuntu', 'Debian']);
    expect(sectionOf('Windows').textContent).toContain('Windows work');
    expect(sectionOf('Ubuntu').textContent).toContain('Ubuntu work');
    expect(sectionOf('Ubuntu').querySelector('section[aria-label="/home/me/demo"]')).not.toBeNull();
  });

  it('shows a stopped distribution as "Stopped" with the button that starts it, and does not read it on open', async () => {
    const { calls } = await open();
    expect(sectionOf('Debian').textContent).toContain('Stopped');
    expect(startDebian()).toBeDefined();
    expect(calls.some((call) => call.url.includes('environment='))).toBe(false);
  });

  it('pressing the button asks for that environment, shows "Starting…" while it runs, then shows its rows', async () => {
    let answer: (response: Response) => void = () => {};
    const { calls } = await open(() => new Promise<Response>((resolve) => (answer = resolve)));
    flushSync(() => startDebian()!.click());
    await settle();
    expect(calls.filter((call) => call.url === '/api/past-sessions?environment=Debian')).toHaveLength(1);
    const busy = buttonNamed('Starting…');
    expect(busy).toBeDefined();
    expect(busy!.disabled).toBe(true);
    expect(busy!.getAttribute('aria-busy')).toBe('true');
    answer(ok(DEBIAN_GROUPS));
    await settle();
    expect(sectionOf('Debian').textContent).toContain('Debian work');
    expect(sectionOf('Debian').textContent).not.toContain('Stopped');
    expect(startDebian()).toBeUndefined();
  });

  it('shows "No sessions." in the section when the started distribution has none', async () => {
    await open(async () => ok([]));
    flushSync(() => startDebian()!.click());
    await settle();
    expect(sectionOf('Debian').textContent).toContain('No sessions.');
  });

  it('a failure shows the error and keeps the stopped group', async () => {
    await open(async () => ok({ error: 'x' }, 500));
    flushSync(() => startDebian()!.click());
    await settle();
    expect(document.querySelector('[role="dialog"]')!.textContent).toContain('Could not load the sessions of this environment.');
    expect(startDebian()).toBeDefined();
  });

  it('hides the stopped group while a search is typed', async () => {
    await open();
    search('work');
    expect(startDebian()).toBeUndefined();
    expect(environmentSections().map((section) => section.getAttribute('aria-label'))).not.toContain('Debian');
  });
});
