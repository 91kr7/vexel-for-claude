// ExternalSessionScanner, environment of each entry and WSL files: plan-windows_native/REQ-58, REQ-59, REQ-60, REQ-63.
import { describe, expect, it } from 'vitest';
import type { RunningSessionFile } from '../history/external-session-check.js';
import type { PastSession } from '../history/session-history.js';
import { type ExternalSessionChange, ExternalSessionScanner } from './external-session-scanner.js';

const SCAN_TIME = new Date('2026-12-09T09:00:00.000Z');

const file = (pid: number, sessionId: string, cwd: string, extra: Partial<RunningSessionFile> = {}): RunningSessionFile => ({
  pid,
  sessionId,
  cwd,
  kind: 'interactive',
  status: 'idle',
  updatedAt: SCAN_TIME.getTime(),
  ...extra,
});

function scannerOf(files: () => RunningSessionFile[], options: { environment?: string; saved?: Record<string, PastSession> } = {}) {
  const changes: ExternalSessionChange[] = [];
  const scanner = new ExternalSessionScanner({
    check: { runningSessions: async () => files().map((f) => ({ ...f })) },
    history: { get: async (id: string) => options.saved?.[id] },
    hostedPids: () => [],
    hostedSessionIds: () => new Set<string>(),
    ...(options.environment !== undefined ? { environment: options.environment } : {}),
    now: () => SCAN_TIME,
  });
  scanner.onChange((change) => changes.push(change));
  return { scanner, changes };
}

describe('ExternalSessionScanner environment', () => {
  // plan-windows_native/REQ-63
  it('gives a WSL entry the distribution of its file, also on a Windows backend', async () => {
    const { scanner } = scannerOf(() => [file(1, 'wsl', '/home/me/demo', { distribution: 'Ubuntu' })], { environment: 'Windows' });
    await scanner.scan();
    expect(scanner.get('wsl')?.environment).toBe('Ubuntu');
  });

  // plan-windows_native/REQ-63
  it('gives an entry of the local folder the environment of the backend', async () => {
    const { scanner } = scannerOf(() => [file(1, 'win', 'C:\\Work\\demo')], { environment: 'Windows' });
    await scanner.scan();
    expect(scanner.get('win')?.environment).toBe('Windows');
  });

  it('gives no environment when neither the file nor the backend has one', async () => {
    const { scanner } = scannerOf(() => [file(1, 'linux', '/home/me/demo')]);
    await scanner.scan();
    expect(scanner.get('linux')).toBeDefined();
    expect(scanner.get('linux')).not.toHaveProperty('environment');
  });

  // plan-windows_native/REQ-58: the Linux cwd of a WSL file stays as it is
  it('keeps the Linux folder of a WSL entry', async () => {
    const { scanner } = scannerOf(() => [file(1, 'wsl', '/home/me/demo', { distribution: 'Ubuntu' })], { environment: 'Windows' });
    await scanner.scan();
    expect(scanner.get('wsl')).toMatchObject({ folder: '/home/me/demo', label: 'demo', external: true });
  });

  // plan-windows_native/REQ-60
  it.each([
    ['busy', 'working'],
    ['waiting', 'needs_input'],
    ['idle', 'idle'],
  ])('maps the status %s of a WSL file to the state %s', async (status, state) => {
    const { scanner } = scannerOf(() => [file(1, 'wsl', '/home/me/demo', { distribution: 'Ubuntu', status })], { environment: 'Windows' });
    await scanner.scan();
    expect(scanner.get('wsl')?.state).toBe(state);
  });

  // plan-windows_native/REQ-60, REQ-63: an ended WSL entry keeps its environment
  it('ends a WSL entry whose file is gone, and the ended entry keeps its environment', async () => {
    let files = [file(1, 'wsl', '/home/me/demo', { distribution: 'Ubuntu' })];
    const saved = { wsl: { id: 'wsl', folder: '/home/me/demo', firstUserMessage: 'Fix it', lastModified: SCAN_TIME } };
    const { scanner, changes } = scannerOf(() => files, { environment: 'Windows', saved });
    await scanner.scan();
    files = [];
    await scanner.scan();
    expect(scanner.get('wsl')).toMatchObject({ state: 'ended', environment: 'Ubuntu' });
    const last = changes.at(-1);
    expect(last?.type).toBe('session');
    expect(last?.type === 'session' && last.session.environment).toBe('Ubuntu');
  });

  // plan-windows_native/REQ-59: a distribution that starts joins, one that stops leaves at the next scan
  it('follows the distribution files from one scan to the next', async () => {
    let files: RunningSessionFile[] = [];
    const { scanner } = scannerOf(() => files, { environment: 'Windows' });
    await scanner.scan();
    expect(scanner.list()).toEqual([]);
    files = [file(1, 'debian', '/home/me/demo', { distribution: 'Debian' })];
    await scanner.scan();
    expect(scanner.get('debian')).toMatchObject({ state: 'idle', environment: 'Debian' });
    files = [];
    await scanner.scan();
    expect(scanner.get('debian')?.state).toBe('ended');
  });

  it('notifies a change of environment as a change of the entry', async () => {
    let files = [file(1, 'same', '/home/me/demo', { distribution: 'Ubuntu' })];
    const { scanner, changes } = scannerOf(() => files, { environment: 'Windows' });
    await scanner.scan();
    const before = changes.length;
    files = [file(1, 'same', '/home/me/demo', { distribution: 'Alpine' })];
    await scanner.scan();
    expect(changes.length).toBe(before + 1);
    expect(scanner.get('same')?.environment).toBe('Alpine');
  });
});
