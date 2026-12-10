// The environment in the marker records, plan-windows_native/REQ-80: a hosted WSL session is recorded with its
// distribution and its Linux folder. Temp folders only: runs on every platform.
import { existsSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempDir, waitFor } from '../test-support.js';
import { type ProcessMarkerRecord, readProcessMarkerRecords, recordWindowsProcesses } from './windows-process-markers.js';

interface FakeSession {
  id: string;
  pid: number;
  cwd: string;
  environment?: string;
  onExit(listener: () => void): void;
}

function fakeRegistry() {
  const listeners: Array<(session: FakeSession) => void> = [];
  return {
    onSessionStart: (listener: (session: FakeSession) => void) => void listeners.push(listener),
    start: (session: FakeSession) => listeners.forEach((listener) => listener(session)),
  };
}

const readRecord = async (dir: string, pid: number) => JSON.parse(await readFile(path.join(dir, `${pid}.json`), 'utf8')) as ProcessMarkerRecord;

describe('marker records of hosted WSL sessions', () => {
  it('a session in a distribution is recorded with its environment and its Linux folder; a Windows session with none', async () => {
    const dir = await tempDir();
    const registry = fakeRegistry();
    await recordWindowsProcesses({ dir, registry, ownEnvironment: {}, ownPid: 4242, ownCwd: 'C:\\repo', isAlive: () => true });
    registry.start({ id: 'wsl-session', pid: 6001, cwd: '/home/me/demo', environment: 'Ubuntu', onExit: () => undefined });
    registry.start({ id: 'win-session', pid: 6002, cwd: 'C:\\work\\demo', onExit: () => undefined });
    await waitFor(() => existsSync(path.join(dir, '6001.json')) && existsSync(path.join(dir, '6002.json')), 'session records', 5000);
    expect(await readRecord(dir, 6001)).toMatchObject({ pid: 6001, cwd: '/home/me/demo', environment: 'Ubuntu', markers: { sessionId: 'wsl-session' } });
    expect(await readRecord(dir, 6002)).not.toHaveProperty('environment');
  });

  it('readProcessMarkerRecords keeps a record with a text environment and skips one whose environment is not text', async () => {
    const dir = await tempDir();
    const record = (pid: number, environment: unknown) => ({ pid, writtenAt: 1_700_000_000_000, cwd: '/home/me/demo', markers: { testServer: false }, environment });
    await writeFile(path.join(dir, '501.json'), JSON.stringify(record(501, 'Ubuntu')));
    await writeFile(path.join(dir, '502.json'), JSON.stringify(record(502, 42)));
    const records = await readProcessMarkerRecords(dir);
    expect(records.map((entry) => [entry.pid, entry.environment])).toEqual([[501, 'Ubuntu']]);
  });
});
