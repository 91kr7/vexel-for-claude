// @vitest-environment jsdom
// The environment of the Claude session rows in the "Processes" section, plan-windows_native/REQ-80: loadProcesses checks
// it, ProcessesSection shows it as a mark with the tooltip "Environment: <name>".
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadProcesses, type ProcessesResult, type ProcessRow } from './processes-client';
import { ProcessesSection } from './ProcessesSection';
import { mount, unmountAll } from './settings-test-support';

const NOW = 1_800_000_000_000;
const base = { startedAt: NOW - 60_000, thisInstance: false, hosted: true, hanging: false };
const WINDOWS_SESSION: ProcessRow = { ...base, kind: 'claude-session', pid: 201, folder: 'C:\\work\\demo', environment: 'Windows' };
const UBUNTU_SESSION: ProcessRow = { ...base, kind: 'claude-session', pid: 202, folder: '/home/me/demo', label: 'Fix the WSL bug', environment: 'Ubuntu' };
const SERVER: ProcessRow = { kind: 'app-server', pid: 10, startedAt: NOW - 120_000, port: 4001, thisInstance: true, hosted: false, hanging: false };

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
});

function answer(body: unknown) {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))));
}

describe('loadProcesses with environments', () => {
  it('keeps the environment of the rows that have one', async () => {
    answer({ processes: [SERVER, WINDOWS_SESSION, UBUNTU_SESSION] });
    expect(await loadProcesses()).toEqual({ status: 'loaded', processes: [SERVER, WINDOWS_SESSION, UBUNTU_SESSION] });
  });

  it.each([[42], [null], [true], [['Ubuntu']]])('fails on a row whose environment is not text: %j', async (environment) => {
    answer({ processes: [SERVER, { ...UBUNTU_SESSION, environment }] });
    expect(await loadProcesses()).toEqual({ status: 'failed' });
  });
});

describe('ProcessesSection with environments', () => {
  const text = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const rows = (host: HTMLElement) => [...host.querySelectorAll('[aria-label="Processes"] > li')];
  const until = (check: () => boolean) => vi.waitFor(() => expect(check()).toBe(true));

  async function shown(processes: ProcessRow[]) {
    const load = vi.fn(async (): Promise<ProcessesResult> => ({ status: 'loaded', processes }));
    const host = mount(<ProcessesSection load={load} now={() => NOW} />);
    await until(() => rows(host).length === processes.length);
    return host;
  }
  const markOf = (row: Element, name: string) => [...row.querySelectorAll('*')].find((element) => element.children.length === 0 && text(element) === name);

  it('marks each Claude session with its environment, "Windows" or the distribution, with its tooltip', async () => {
    const host = await shown([WINDOWS_SESSION, UBUNTU_SESSION]);
    const [windowsRow, ubuntuRow] = rows(host);
    const windowsMark = markOf(windowsRow!, 'Windows');
    const ubuntuMark = markOf(ubuntuRow!, 'Ubuntu');
    expect(windowsMark).toBeDefined();
    expect(ubuntuMark).toBeDefined();
    expect(windowsMark!.closest('[title]')?.getAttribute('title')).toBe('Environment: Windows');
    expect(ubuntuMark!.closest('[title]')?.getAttribute('title')).toBe('Environment: Ubuntu');
    expect(text(ubuntuRow)).toContain('/home/me/demo');
    expect(text(ubuntuRow)).toContain('Fix the WSL bug');
  });

  it('shows no environment mark on a row without one, as on a Linux or macOS backend', async () => {
    const { environment: _windows, ...linuxSession } = WINDOWS_SESSION;
    const host = await shown([SERVER, { ...linuxSession, folder: '/home/me/demo' }]);
    for (const row of rows(host)) {
      expect(text(row)).not.toContain('Windows');
      expect(row.querySelector('[title^="Environment:"]')).toBeNull();
    }
  });
});
