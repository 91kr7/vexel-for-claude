import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { tempDir, waitFor } from '../test-support.js';
import { parseMarkers } from './process-reader.js';
import {
  type ProcessMarkerRecord,
  markersOfEnvironment,
  processMarkerDirOf,
  readProcessMarkerRecords,
  recordWindowsProcesses,
} from './windows-process-markers.js';

// Unit tests of the WindowsProcessMarkers spec, plan-windows_native/REQ-13 and REQ-14.
const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));

interface FakeSession {
  id: string;
  pid: number;
  cwd: string;
  exit(): void;
  onExit(listener: () => void): void;
}

function fakeSession(id: string, pid: number, cwd: string): FakeSession {
  const listeners: Array<() => void> = [];
  return {
    id,
    pid,
    cwd,
    exit: () => listeners.forEach((listener) => listener()),
    onExit: (listener) => void listeners.push(listener),
  };
}

function fakeRegistry() {
  const listeners: Array<(session: FakeSession) => void> = [];
  return {
    onSessionStart: (listener: (session: FakeSession) => void) => void listeners.push(listener),
    start: (session: FakeSession) => listeners.forEach((listener) => listener(session)),
  };
}

const readRecord = async (dir: string, pid: number) => JSON.parse(await readFile(path.join(dir, `${pid}.json`), 'utf8')) as ProcessMarkerRecord;
const record = (pid: number, overrides: Partial<ProcessMarkerRecord> = {}): ProcessMarkerRecord => ({
  pid,
  writtenAt: 1_700_000_000_000,
  cwd: 'C:\\work',
  markers: { testServer: false },
  ...overrides,
});

describe('processMarkerDirOf and markersOfEnvironment', () => {
  it('the folder is <dataDir>/processes', () => {
    expect(processMarkerDirOf(path.join('x', 'data'))).toBe(path.join('x', 'data', 'processes'));
  });

  it('gives the markers ProcessReader reads from the same environment', () => {
    const env = {
      AI_CLIENT_SESSION_ID: 's-1',
      AI_CLIENT_LAUNCHER: '1234:1700000000123',
      AI_CLIENT_TEST_SERVER: '1',
      AI_CLIENT_CLAUDE_CLI: 'C:\\repo\\test-support\\fake-claude.mjs',
      PATH: 'C:\\Windows',
    };
    const environ = Object.entries(env).map(([name, value]) => `${name}=${value}`).join('\0');
    expect(markersOfEnvironment(env)).toEqual(parseMarkers(environ));
    expect(markersOfEnvironment(env)).toEqual({
      sessionId: 's-1',
      launcher: { pid: 1234, startTicks: '1700000000123' },
      testServer: true,
      claudeCli: 'C:\\repo\\test-support\\fake-claude.mjs',
    });
  });

  it('an environment with no marker gives only testServer false', () => {
    expect(markersOfEnvironment({ PATH: 'x' })).toEqual({ testServer: false });
  });
});

describe('readProcessMarkerRecords', () => {
  it('a missing folder gives []', async () => {
    expect(await readProcessMarkerRecords(path.join(await tempDir(), 'missing'))).toEqual([]);
  });

  it('gives the valid records and skips non-JSON, bad shapes and names that are not <pid>.json', async () => {
    const dir = await tempDir();
    const good = record(11, { markers: { testServer: true, sessionId: 's' } });
    await writeFile(path.join(dir, '11.json'), JSON.stringify(good));
    await writeFile(path.join(dir, '12.json'), '{ not json');
    await writeFile(path.join(dir, '13.json'), JSON.stringify({ pid: 13, cwd: 'C:\\x' }));
    await writeFile(path.join(dir, '14.json'), JSON.stringify(record(15)));
    await writeFile(path.join(dir, 'other.json'), JSON.stringify(record(16)));
    expect(await readProcessMarkerRecords(dir)).toEqual([good]);
  });
});

describe('plan-windows_native/REQ-14 recordWindowsProcesses', () => {
  it('creates the folder and writes the server record with its pid, folder and markers, launcher included', async () => {
    const dir = path.join(await tempDir(), 'data', 'processes');
    const before = Date.now();
    await recordWindowsProcesses({
      dir,
      registry: fakeRegistry(),
      ownEnvironment: { AI_CLIENT_LAUNCHER: '77:1700000000555', AI_CLIENT_TEST_SERVER: '1' },
      ownPid: 4242,
      ownCwd: 'C:\\repo',
      isAlive: () => true,
    });
    const written = await readRecord(dir, 4242);
    expect(written).toMatchObject({ pid: 4242, cwd: 'C:\\repo', markers: { testServer: true, launcher: { pid: 77, startTicks: '1700000000555' } } });
    expect(written.writtenAt).toBeGreaterThanOrEqual(before);
    expect(written.writtenAt).toBeLessThanOrEqual(Date.now());
  });

  it('removes the records of pids that no longer run and keeps the others', async () => {
    const dir = await tempDir();
    await writeFile(path.join(dir, '501.json'), JSON.stringify(record(501)));
    await writeFile(path.join(dir, '502.json'), JSON.stringify(record(502)));
    await recordWindowsProcesses({ dir, registry: fakeRegistry(), ownEnvironment: {}, ownPid: 4242, ownCwd: 'C:\\repo', isAlive: (pid) => pid === 502 });
    expect((await readdir(dir)).sort()).toEqual(['4242.json', '502.json']);
  });

  it('a session start writes its record with its pid, folder, the session environment and sessionId; its exit removes it', async () => {
    const dir = await tempDir();
    const registry = fakeRegistry();
    await recordWindowsProcesses({
      dir,
      registry,
      ownEnvironment: { AI_CLIENT_LAUNCHER: '77:1700000000555' },
      ownPid: 4242,
      ownCwd: 'C:\\repo',
      sessionEnvironment: () => ({ AI_CLIENT_CLAUDE_CLI: 'C:\\bin\\claude.exe' }),
      isAlive: () => true,
    });
    const session = fakeSession('session-a', 6001, 'C:\\work\\demo');
    registry.start(session);
    await waitFor(() => existsSync(path.join(dir, '6001.json')), 'session record', 5000);
    expect(await readRecord(dir, 6001)).toMatchObject({
      pid: 6001,
      cwd: 'C:\\work\\demo',
      markers: { testServer: false, sessionId: 'session-a', claudeCli: 'C:\\bin\\claude.exe' },
    });
    expect((await readRecord(dir, 6001)).markers.launcher).toBeUndefined();
    session.exit();
    await waitFor(() => !existsSync(path.join(dir, '6001.json')), 'session record removed', 5000);
    expect(existsSync(path.join(dir, '4242.json'))).toBe(true);
  });

  it('a folder that cannot be created does not make the start fail', async () => {
    const root = await tempDir();
    const file = path.join(root, 'a-file');
    await writeFile(file, 'x');
    await expect(
      recordWindowsProcesses({ dir: path.join(file, 'processes'), registry: fakeRegistry(), ownEnvironment: {}, ownPid: 4242, isAlive: () => true }),
    ).resolves.toBeUndefined();
  });

  it('when the server process exits, the records it wrote are removed', async () => {
    const root = await tempDir();
    const dir = path.join(root, 'processes');
    await mkdir(dir);
    await writeFile(path.join(dir, '9.json'), JSON.stringify(record(9)));
    const moduleUrl = pathToFileURL(path.join(repoRoot, 'src', 'server', 'processes', 'windows-process-markers.ts')).href;
    const script = path.join(root, 'server.mts');
    await writeFile(
      script,
      `import { recordWindowsProcesses } from ${JSON.stringify(moduleUrl)};
const listeners = [];
await recordWindowsProcesses({
  dir: ${JSON.stringify(dir)},
  registry: { onSessionStart: (listener) => listeners.push(listener) },
  ownEnvironment: {},
  isAlive: () => true,
});
for (const listener of listeners) listener({ id: 's', pid: 7001, cwd: ${JSON.stringify(root)}, onExit() {} });
const until = Date.now() + 5000;
while (Date.now() < until) {
  const { existsSync } = await import('node:fs');
  if (existsSync(${JSON.stringify(path.join(dir, '7001.json'))})) break;
  await new Promise((resolve) => setTimeout(resolve, 20));
}
console.log('written');
process.exit(0);
`,
    );
    const child = spawn(process.execPath, ['--import', 'tsx', script], { cwd: repoRoot, stdio: ['ignore', 'pipe', 'inherit'] });
    let output = '';
    child.stdout.on('data', (chunk) => (output += String(chunk)));
    const code = await new Promise<number | null>((resolve) => child.once('exit', resolve));
    expect(output).toContain('written');
    expect(code).toBe(0);
    expect((await readdir(dir)).sort()).toEqual(['9.json']);
  }, 30_000);
});
