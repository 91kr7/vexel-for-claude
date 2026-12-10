// plan-windows_native/REQ-58, REQ-59, REQ-60, REQ-61 against the real running default distribution, on Windows only.
// Fixtures live in a temporary folder under /tmp of the distribution, never in its ~/.claude. A stopped distribution is never touched.
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TranscriptReader } from '../external/transcript-reader.js';
import { ExternalSessionCheck } from '../history/external-session-check.js';
import { SessionHistory } from '../history/session-history.js';
import { WslDistributionAccess, wslWindowsPath } from './wsl-distribution-access.js';
import { decodeWslOutput, listWslDistributions } from './wsl-distribution-list.js';

function runningNames(): string[] {
  try {
    const output = execFileSync('wsl.exe', ['--list', '--running', '--quiet'], { windowsHide: true });
    return decodeWslOutput(output).split(/\r?\n/).map((line) => line.trim()).filter(Boolean).sort();
  } catch {
    return [];
  }
}

const runningAtStart = process.platform === 'win32' ? runningNames() : [];
const distribution = runningAtStart[0];

describe.runIf(distribution !== undefined)('WSL with a real running distribution', () => {
  const d = distribution!;
  const access = new WslDistributionAccess();
  let fixture: string;
  let sleeper: ChildProcess | undefined;
  let sleeperPid: number | undefined;

  beforeAll(async () => {
    fixture = (await access.run(d, ['mktemp', '-d', '/tmp/ai-client-wsl-test-XXXXXX'])).stdout.trim();
    expect(fixture).toMatch(/^\/tmp\/ai-client-wsl-test-/);
  }, 30_000);

  afterAll(async () => {
    if (sleeperPid !== undefined) await access.run(d, ['kill', String(sleeperPid)]).catch(() => undefined);
    sleeper?.kill();
    if (fixture?.startsWith('/tmp/ai-client-wsl-test-')) await access.run(d, ['rm', '-rf', fixture]);
  }, 30_000);

  // plan-windows_native/REQ-59
  it('lists the running distribution as running, and the list starts no distribution', async () => {
    const list = await listWslDistributions();
    expect(list.find((entry) => entry.name === d)?.running).toBe(true);
    expect(list.filter((entry) => entry.running).map((entry) => entry.name).sort()).toEqual(runningAtStart);
    expect(runningNames()).toEqual(runningAtStart);
  }, 30_000);

  // plan-windows_native/REQ-58, REQ-59
  it('gives the Claude Code folder and the process table of the running distribution as \\\\wsl.localhost paths', async () => {
    const folders = await access.runningClaudeFolders();
    const folder = folders.find((entry) => entry.distribution === d);
    expect(folder).toBeDefined();
    expect(folder!.claudeDir.startsWith(`\\\\wsl.localhost\\${d}\\`)).toBe(true);
    expect(folder!.claudeDir.endsWith('\\.claude')).toBe(true);
    expect(folder!.procDir).toBe(`\\\\wsl.localhost\\${d}\\proc`);
    expect(existsSync(path.join(folder!.procDir, '1'))).toBe(true);
    expect(folders.map((entry) => entry.distribution).sort()).toEqual(runningAtStart);
  }, 30_000);

  // plan-windows_native/REQ-58, REQ-60, REQ-61
  it('reads a live WSL session through \\\\wsl.localhost, ends it with its process, and finds its transcript', async () => {
    sleeper = spawn('wsl.exe', ['--distribution', d, '--exec', 'sh', '-c', 'echo $$; exec sleep 300'], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    sleeperPid = await new Promise<number>((resolve, reject) => {
      let text = '';
      sleeper!.stdout!.on('data', (chunk: Buffer) => {
        text += chunk.toString('utf8');
        const pid = /^(\d+)\s/.exec(text)?.[1];
        if (pid) resolve(Number(pid));
      });
      sleeper!.once('error', reject);
      setTimeout(() => reject(new Error(`no pid from the distribution: ${text}`)), 20_000);
    });

    const claudeDir = wslWindowsPath(d, `${fixture}/.claude`);
    await mkdir(path.join(claudeDir, 'sessions'), { recursive: true });
    await writeFile(
      path.join(claudeDir, 'sessions', `${sleeperPid}.json`),
      JSON.stringify({ pid: sleeperPid, sessionId: 'wsl-real-1', cwd: '/home/me/demo', kind: 'interactive', status: 'busy', updatedAt: Date.now() }),
    );
    const transcript = path.join(claudeDir, 'projects', '-home-me-demo', 'wsl-real-1.jsonl');
    await mkdir(path.dirname(transcript), { recursive: true });
    await writeFile(transcript, `${JSON.stringify({ type: 'user', cwd: '/home/me/demo', message: { role: 'user', content: 'Fix the bug' } })}\n`);

    const wsl = { runningClaudeFolders: async () => [{ distribution: d, claudeDir, procDir: wslWindowsPath(d, '/proc') }] };
    const check = new ExternalSessionCheck({ claudeDir: path.join(claudeDir, 'no-local'), wsl, wslReadLimitMs: 10_000 });

    expect(await check.runningSessions([])).toEqual([
      expect.objectContaining({ pid: sleeperPid, sessionId: 'wsl-real-1', status: 'busy', distribution: d }),
    ]);
    expect(await new TranscriptReader({ claudeDir: path.join(claudeDir, 'no-local'), wsl }).locate('/home/me/demo', 'wsl-real-1')).toBe(transcript);
    expect(await new SessionHistory({ claudeDir: path.join(claudeDir, 'no-local'), wsl }).get('wsl-real-1')).toMatchObject({
      folder: '/home/me/demo',
      firstUserMessage: 'Fix the bug',
    });

    const pid = sleeperPid;
    await access.run(d, ['kill', String(pid)]);
    sleeperPid = undefined;
    const deadline = Date.now() + 10_000;
    let ids = await check.runningSessionIds([]);
    while (ids.size > 0 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      ids = await check.runningSessionIds([]);
    }
    expect([...ids]).toEqual([]);

    // plan-windows_native/REQ-61: reading created nothing in the fixture folder
    const listing = (await access.run(d, ['find', `${fixture}/.claude`, '-mindepth', '1'])).stdout.trim().split('\n').sort();
    const base = `${fixture}/.claude`;
    expect(listing).toEqual(
      [`${base}/projects`, `${base}/projects/-home-me-demo`, `${base}/projects/-home-me-demo/wsl-real-1.jsonl`, `${base}/sessions`, `${base}/sessions/${pid}.json`].sort(),
    );
  }, 60_000);
});
