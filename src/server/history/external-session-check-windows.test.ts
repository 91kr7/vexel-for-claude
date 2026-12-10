// plan-windows_native/REQ-4, REQ-5, REQ-6: with no procDir on Windows, the system tells whether the process exists.
import { spawnSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { tempDir } from '../test-support.js';
import { ExternalSessionCheck } from './external-session-check.js';

// The System process of Windows: always running, and owned by another user.
const SYSTEM_PID = 4;

let claudeDir: string;

const writeSessionFile = (pid: number, sessionId: string) =>
  writeFile(path.join(claudeDir, 'sessions', `${pid}.json`), JSON.stringify({ sessionId }));
const systemIds = async (hostedPids: number[] = []) =>
  [...(await new ExternalSessionCheck({ claudeDir }).runningSessionIds(hostedPids))].sort();

describe.runIf(process.platform === 'win32')('ExternalSessionCheck without procDir on Windows', () => {
  beforeEach(async () => {
    claudeDir = await tempDir('ai-client-claude-');
    await mkdir(path.join(claudeDir, 'sessions'));
  });

  it('gives a session whose process runs, and leaves out one whose process has ended', async () => {
    const endedPid = spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/c', 'exit 0']).pid;
    await writeSessionFile(process.pid, 'running');
    await writeSessionFile(endedPid, 'ended');
    expect(await systemIds()).toEqual(['running']);
  });

  it('gives a session whose process belongs to another user', async () => {
    await writeSessionFile(SYSTEM_PID, 'other-user');
    expect(await systemIds()).toEqual(['other-user']);
  });

  it('never takes pid 0 as alive', async () => {
    await writeSessionFile(0, 'pid-zero');
    expect(await systemIds()).toEqual([]);
  });

  it('leaves out a running process that the client hosts', async () => {
    await writeSessionFile(process.pid, 'hosted');
    expect(await systemIds([process.pid])).toEqual([]);
  });
});
