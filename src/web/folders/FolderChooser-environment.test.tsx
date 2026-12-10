// @vitest-environment jsdom
// FolderChooser with environments: plan-windows_native/REQ-67, REQ-68, REQ-74, REQ-77.
import { flushSync } from 'react-dom';
import { type Root, createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BACKEND_PLATFORM_ATTRIBUTE } from '../page-platform';
import { FolderChooser } from './FolderChooser';

interface Call {
  url: string;
  method: string;
  body?: unknown;
}

const ENVIRONMENTS = [
  { name: 'Windows', distribution: false },
  { name: 'Ubuntu', distribution: true, running: true, default: true },
  { name: 'Debian', distribution: true, running: false, default: false },
  { name: 'Arch', distribution: true, running: false, default: true },
];

const RECENT = [
  { folder: '/home/me/demo', available: true, environment: 'Ubuntu', sessions: [{ id: 'u', label: 'u', lastActivity: '2026-12-09T10:00:00.000Z', runningElsewhere: false }] },
  { folder: '/home/me/demo', available: true, environment: 'Debian', sessions: [{ id: 'd', label: 'd', lastActivity: '2026-12-09T09:00:00.000Z', runningElsewhere: false }] },
  { folder: 'C:\\work\\app', available: true, environment: 'Windows', sessions: [{ id: 'w', label: 'w', lastActivity: '2026-12-09T08:00:00.000Z', runningElsewhere: false }] },
  { folder: '', available: false, environment: 'Arch', stopped: true, sessions: [] },
];

const roots: Root[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) root.unmount();
  document.body.innerHTML = '';
  document.documentElement.removeAttribute(BACKEND_PLATFORM_ATTRIBUTE);
  vi.unstubAllGlobals();
});

const settle = async () => {
  for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
};

const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function stubFetch(options: { environments?: unknown; environmentsFail?: boolean; recent?: unknown } = {}) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      calls.push({ url, method, ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) });
      if (url === '/api/environments') return options.environmentsFail ? ok({ error: 'x' }, 500) : ok(options.environments ?? ENVIRONMENTS);
      if (url === '/api/past-sessions') return ok(options.recent ?? RECENT);
      if (url.startsWith('/api/folders')) {
        const query = new URLSearchParams(url.split('?')[1] ?? '');
        const environment = query.get('environment') ?? undefined;
        const typed = query.get('path') ?? '';
        if (typed.startsWith('\\\\wsl.localhost\\Ubuntu')) return ok({ path: '/home/me', parent: '/home', folders: ['demo'], environment: 'Ubuntu' });
        if (environment) return ok({ path: typed || '/home/me', parent: '/home', folders: ['demo'], environment });
        return ok({ path: typed || 'C:\\Users\\me', parent: 'C:\\Users', folders: ['work'] });
      }
      if (url === '/api/sessions' && method === 'POST') return ok({ id: 'started' }, 201);
      return ok({});
    }),
  );
  return calls;
}

async function open(options: Parameters<typeof stubFetch>[0] & { windows?: boolean } = {}) {
  if (options.windows !== false) document.documentElement.setAttribute(BACKEND_PLATFORM_ATTRIBUTE, 'windows');
  const calls = stubFetch(options);
  const onStarted = vi.fn();
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  flushSync(() => root.render(<FolderChooser onStarted={onStarted} onCancel={() => {}} />));
  await settle();
  return { calls, onStarted };
}

const environmentSelect = () =>
  [...document.querySelectorAll('label')].find((label) => label.querySelector('.field-label')?.textContent === 'Environment')?.querySelector('select') ?? null;
const pathField = () =>
  [...document.querySelectorAll('label')].find((label) => label.querySelector('.field-label')?.textContent === 'Working Directory Path')!.querySelector('input')!;
const buttonNamed = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === name);
const recentRows = () => [...document.querySelectorAll<HTMLInputElement>('[role="radiogroup"][aria-label="Recent Projects"] input[type="radio"]')];
const folderCalls = (calls: Call[]) => calls.filter((call) => call.url.startsWith('/api/folders'));

function choose(select: HTMLSelectElement, value: string) {
  flushSync(() => {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

function type(input: HTMLInputElement, text: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  flushSync(() => {
    setter.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('FolderChooser on a Windows backend', () => {
  it('shows "Environment" above the path field, Windows selected, then each distribution with its default and stopped marks', async () => {
    await open();
    const select = environmentSelect();
    expect(select).not.toBeNull();
    expect([...select!.options].map((option) => option.textContent?.trim())).toEqual(['Windows', 'Ubuntu (default)', 'Debian (stopped)', 'Arch (default, stopped)']);
    expect(select!.value).toBe('Windows');
    expect(select!.compareDocumentPosition(pathField()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('hides "Environment" when the route gives only Windows, or fails', async () => {
    await open({ environments: [{ name: 'Windows', distribution: false }] });
    expect(environmentSelect()).toBeNull();
    for (const root of roots.splice(0)) root.unmount();
    document.body.innerHTML = '';
    await open({ environmentsFail: true });
    expect(environmentSelect()).toBeNull();
  });

  it('choosing a distribution drops the typed path and lists the home of that distribution', async () => {
    const { calls } = await open();
    type(pathField(), 'C:\\Users\\me');
    const before = folderCalls(calls).length;
    choose(environmentSelect()!, 'Debian');
    await settle();
    expect(pathField().value).toBe('/home/me');
    const listing = folderCalls(calls).slice(before);
    expect(listing.length).toBeGreaterThan(0);
    const query = new URLSearchParams(listing.at(-1)!.url.split('?')[1] ?? '');
    expect(query.get('environment')).toBe('Debian');
    expect(query.get('path')).toBeNull();
  });

  it('"Start Session" sends the selected environment with the path', async () => {
    const { calls, onStarted } = await open();
    choose(environmentSelect()!, 'Ubuntu');
    await settle();
    type(pathField(), '/home/me/demo');
    flushSync(() => buttonNamed('Start Session')!.click());
    await settle();
    const start = calls.find((call) => call.url === '/api/sessions' && call.method === 'POST');
    expect(start?.body).toMatchObject({ path: '/home/me/demo', environment: 'Ubuntu' });
    expect(onStarted).toHaveBeenCalledWith('started');
  });

  it('a listing of a typed \\\\wsl.localhost path selects the distribution of its answer', async () => {
    await open();
    type(pathField(), '\\\\wsl.localhost\\Ubuntu\\home\\me');
    flushSync(() => pathField().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    await settle();
    expect(environmentSelect()!.value).toBe('Ubuntu');
  });

  it('shows one "Recent" row per environment and folder, with an environment chip, and none for a stopped group', async () => {
    await open();
    const rows = recentRows();
    expect(rows).toHaveLength(3);
    const chips = [...document.querySelectorAll<HTMLElement>('[role="radiogroup"][aria-label="Recent Projects"] .mono-chip')];
    expect(chips.map((chip) => [chip.textContent?.trim(), chip.title])).toEqual([
      ['Ubuntu', 'Environment: Ubuntu'],
      ['Debian', 'Environment: Debian'],
      ['Windows', 'Environment: Windows'],
    ]);
  });

  it('choosing a "Recent" row selects its environment and checks only that row', async () => {
    const { calls } = await open();
    const debianRow = recentRows()[1]!;
    flushSync(() => debianRow.click());
    await settle();
    expect(pathField().value).toBe('/home/me/demo');
    expect(environmentSelect()!.value).toBe('Debian');
    expect(recentRows().map((row) => row.checked)).toEqual([false, true, false]);
    const query = new URLSearchParams(folderCalls(calls).at(-1)!.url.split('?')[1] ?? '');
    expect(query.get('environment')).toBe('Debian');
  });
});

describe('FolderChooser on Linux and macOS', () => {
  it('shows no "Environment" field and never asks for the environments', async () => {
    const { calls } = await open({ windows: false });
    expect(environmentSelect()).toBeNull();
    expect(calls.some((call) => call.url === '/api/environments')).toBe(false);
    expect(folderCalls(calls).every((call) => !call.url.includes('environment='))).toBe(true);
  });
});
