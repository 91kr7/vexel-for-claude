// @vitest-environment jsdom
// The environment of the open session in every git request of the page (plan-windows_native/REQ-79): the stores
// useRepositoryLookup, useChanges, useFileDiff, useCommitFileDiff, useHistory and useCommitFiles.
import { flushSync } from 'react-dom';
import { type Root, createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useChanges } from './changes-store';
import { useCommitFiles } from './commit-files-store';
import { useCommitFileDiff, useFileDiff } from './diff-store';
import { useHistory } from './history-store';
import { useRepositoryLookup } from './repository-lookup-store';

const ROOT = '/home/me/demo';
const HASH = 'a'.repeat(40);

type Hook = (environment: string | undefined) => unknown;
const HOOKS: [string, string, Hook][] = [
  ['useRepositoryLookup', '/api/git/repository', (environment) => useRepositoryLookup(ROOT, 0, environment)],
  ['useChanges', '/api/git/changes', (environment) => useChanges([ROOT], 0, environment)],
  ['useFileDiff', '/api/git/diff', (environment) => useFileDiff(ROOT, { group: 'unstaged', kind: 'modified', path: 'a.txt' }, environment)],
  ['useCommitFileDiff', '/api/git/commit-diff', (environment) => useCommitFileDiff(ROOT, HASH, { kind: 'modified', path: 'a.txt' } as never, environment)],
  ['useHistory', '/api/git/history', (environment) => useHistory([ROOT], 0, environment)],
  ['useCommitFiles', '/api/git/commit-files', (environment) => useCommitFiles(ROOT, HASH, environment)],
];

/** A valid answer of each route, so that no store retries or fails. */
function bodyOf(pathname: string): unknown {
  if (pathname === '/api/git/repository') return { status: 'none' };
  if (pathname === '/api/git/changes') return { changes: [] };
  if (pathname === '/api/git/history') return { commits: [], hasMore: false };
  if (pathname === '/api/git/commit-files') return { files: [] };
  return { binary: false, cut: false, lines: [] };
}

let latest: unknown;
const roots: Root[] = [];
let fetchMock: ReturnType<typeof vi.fn>;

function Probe({ hook, environment }: { hook: Hook; environment: string | undefined }) {
  latest = hook(environment);
  return null;
}

// flushSync commits the render and its effects at once, also where NODE_ENV=production leaves React without `act`.
function mount(hook: Hook, environment: string | undefined) {
  const root = createRoot(document.createElement('div'));
  roots.push(root);
  flushSync(() => root.render(<Probe hook={hook} environment={environment} />));
  return { setEnvironment: (next: string | undefined) => flushSync(() => root.render(<Probe hook={hook} environment={next} />)) };
}

beforeEach(() => {
  fetchMock = vi.fn((input: unknown) => {
    const url = new URL(String(input), 'http://localhost');
    return Promise.resolve(new Response(JSON.stringify(bodyOf(url.pathname)), { status: 200 }));
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  for (const root of roots.splice(0)) root.unmount();
  vi.unstubAllGlobals();
});

const until = (check: () => boolean) => vi.waitFor(() => expect(check()).toBe(true));
const urls = () => fetchMock.mock.calls.map((call) => new URL(String(call[0]), 'http://localhost'));

describe.each(HOOKS)('%s', (_name, route, hook) => {
  it('without an environment sends the request as before, with no environment parameter', async () => {
    mount(hook, undefined);
    await until(() => urls().length > 0);
    for (const url of urls()) {
      expect(url.pathname).toBe(route);
      expect(url.searchParams.get('path')).toBe(ROOT);
      expect(url.searchParams.has('environment')).toBe(false);
    }
  });

  it('with an environment sends it in each request, encoded', async () => {
    mount(hook, 'Ubuntu-24.04 & co');
    await until(() => urls().length > 0);
    for (const url of urls()) {
      expect(url.pathname).toBe(route);
      expect(url.searchParams.get('path')).toBe(ROOT);
      expect(url.searchParams.get('environment')).toBe('Ubuntu-24.04 & co');
    }
  });

  it('a new environment reads again with the new environment', async () => {
    const view = mount(hook, 'Ubuntu');
    await until(() => urls().length > 0);
    const before = urls().length;
    view.setEnvironment('Debian');
    await until(() => urls().length > before);
    expect(urls().at(-1)!.searchParams.get('environment')).toBe('Debian');
  });
});

describe('a new environment drops the old answer', () => {
  it('useRepositoryLookup is loading until the answer for the new environment', async () => {
    const view = mount(HOOKS[0]![2], 'Ubuntu');
    await until(() => (latest as { status: string }).status === 'none');
    fetchMock.mockImplementation(() => new Promise<Response>(() => undefined));
    view.setEnvironment('Debian');
    expect(latest).toEqual({ status: 'loading' });
  });

  it('useChanges drops every state and reads every root again', async () => {
    const view = mount(HOOKS[1]![2], 'Ubuntu');
    await until(() => (latest as { status: string }[])[0]?.status === 'loaded');
    fetchMock.mockImplementation(() => new Promise<Response>(() => undefined));
    view.setEnvironment('Debian');
    await until(() => JSON.stringify(latest) === JSON.stringify([{ status: 'loading' }]));
  });
});
