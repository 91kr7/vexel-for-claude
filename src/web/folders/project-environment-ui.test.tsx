// @vitest-environment jsdom
// Project rows of one environment: plan-windows_native/REQ-77, REQ-78.
import { flushSync } from 'react-dom';
import { type Root, createRoot } from 'react-dom/client';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProjectFavoriteButton } from './ProjectFavoriteButton';
import { ProjectList } from './ProjectList';
import { ProjectListStore } from './project-list-store';
import { ProjectRemoveButton } from './ProjectRemoveButton';
import { SessionNameDialog } from './SessionNameDialog';

interface Call {
  url: string;
  method: string;
  body?: Record<string, unknown>;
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

function stubFetch(): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), method: init?.method ?? 'GET', ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) });
      if (String(input) === '/api/sessions') return new Response(JSON.stringify({ id: 'new' }), { status: 201, headers: { 'content-type': 'application/json' } });
      return new Response(null, { status: 204 });
    }),
  );
  return calls;
}

function mount(element: ReactElement): HTMLElement {
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  flushSync(() => root.render(element));
  return host;
}

const session = (lastActivity: string) => ({ id: `id-${lastActivity}`, label: 'Label', lastActivity, runningElsewhere: false });

describe('ProjectFavoriteButton and ProjectRemoveButton', () => {
  it('send the environment of a distribution project with the folder', async () => {
    const calls = stubFetch();
    const favorite = mount(<ProjectFavoriteButton folder="/home/me/demo" environment="Ubuntu" favorite={false} />);
    flushSync(() => favorite.querySelector('button')!.click());
    const remove = mount(<ProjectRemoveButton folder="/home/me/demo" environment="Debian" />);
    flushSync(() => remove.querySelector('button')!.click());
    await settle();
    expect(calls.find((call) => call.url === '/api/projects/favorite')?.body).toEqual({ folder: '/home/me/demo', favorite: true, environment: 'Ubuntu' });
    expect(calls.find((call) => call.url === '/api/projects/remove')?.body).toEqual({ folder: '/home/me/demo', environment: 'Debian' });
  });

  it('send no environment for a project with none', async () => {
    const calls = stubFetch();
    const favorite = mount(<ProjectFavoriteButton folder="/work/a" favorite={true} />);
    flushSync(() => favorite.querySelector('button')!.click());
    const remove = mount(<ProjectRemoveButton folder="/work/a" />);
    flushSync(() => remove.querySelector('button')!.click());
    await settle();
    expect(calls.find((call) => call.url === '/api/projects/favorite')?.body).toEqual({ folder: '/work/a', favorite: false });
    expect(calls.find((call) => call.url === '/api/projects/remove')?.body).toEqual({ folder: '/work/a' });
  });
});

describe('SessionNameDialog', () => {
  it('shows the environment of the project and starts the session in it', async () => {
    const calls = stubFetch();
    const onStarted = vi.fn();
    const project = { folder: '/home/me/demo', lastActivity: '2026-12-09T10:00:00.000Z', available: true, favorite: false, environment: 'Ubuntu' };
    mount(<SessionNameDialog project={project} onStarted={onStarted} onCancel={() => {}} />);
    const chip = [...document.querySelectorAll<HTMLElement>('.mono-chip')].find((element) => element.textContent?.trim() === 'Ubuntu');
    expect(chip).toBeDefined();
    const start = [...document.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent?.trim() === 'Start Session')!;
    flushSync(() => start.click());
    await settle();
    expect(calls.find((call) => call.url === '/api/sessions')?.body).toMatchObject({ path: '/home/me/demo', environment: 'Ubuntu' });
    expect(onStarted).toHaveBeenCalledWith('new');
  });

  it('sends no environment for a project with none', async () => {
    const calls = stubFetch();
    const project = { folder: '/work/a', lastActivity: '2026-12-09T10:00:00.000Z', available: true, favorite: false };
    mount(<SessionNameDialog project={project} onStarted={() => {}} onCancel={() => {}} />);
    const start = [...document.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent?.trim() === 'Start Session')!;
    flushSync(() => start.click());
    await settle();
    expect(calls.find((call) => call.url === '/api/sessions')?.body).not.toHaveProperty('environment');
  });
});

describe('ProjectList', () => {
  it('shows two rows for the same path in two environments, each with its environment chip, and gives the row project with its environment', async () => {
    stubFetch();
    const store = new ProjectListStore(async () => [
      { folder: '/home/me/demo', available: true, environment: 'Ubuntu', sessions: [session('2026-12-09T10:00:00.000Z')] },
      { folder: '/home/me/demo', available: true, environment: 'Debian', sessions: [session('2026-12-09T09:00:00.000Z')] },
    ]);
    store.load();
    await settle();
    const onChoose = vi.fn();
    mount(<ProjectList store={store} onChoose={onChoose} />);
    await settle();
    const chips = [...document.querySelectorAll<HTMLElement>('.mono-chip')].filter((chip) => chip.title.startsWith('Environment: '));
    expect(chips.map((chip) => [chip.textContent?.trim(), chip.title])).toEqual([
      ['Ubuntu', 'Environment: Ubuntu'],
      ['Debian', 'Environment: Debian'],
    ]);
    const debianRow = chips[1]!.closest<HTMLElement>('[role="button"], button, li')!;
    flushSync(() => debianRow.click());
    expect(onChoose).toHaveBeenCalledWith(expect.objectContaining({ folder: '/home/me/demo', environment: 'Debian' }));
  });
});
