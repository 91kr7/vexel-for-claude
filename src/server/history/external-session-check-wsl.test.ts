// ExternalSessionCheck with the WSL option: plan-windows_native/REQ-58, REQ-59, REQ-60, REQ-61, REQ-62.
// Each fake distribution is a temporary folder with a Claude Code folder and a fake process table.
import { mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { tempDir } from '../test-support.js';
import type { WslClaudeFolder } from '../wsl/wsl-distribution-access.js';
import { ExternalSessionCheck } from './external-session-check.js';

let localClaudeDir: string;
let localProcDir: string;

interface FakeDistribution extends WslClaudeFolder {
  /** Writes `sessions/<pid>.json` and, when alive, the `<procDir>/<pid>` folder. */
  session(pid: number, data: object, alive?: boolean): Promise<void>;
}

async function fakeDistribution(name: string): Promise<FakeDistribution> {
  const root = await tempDir(`ai-client-wsl-${name}-`);
  const claudeDir = path.join(root, 'home', 'me', '.claude');
  const procDir = path.join(root, 'proc');
  await mkdir(path.join(claudeDir, 'sessions'), { recursive: true });
  await mkdir(procDir);
  return {
    distribution: name,
    claudeDir,
    procDir,
    async session(pid, data, alive = true) {
      await writeFile(path.join(claudeDir, 'sessions', `${pid}.json`), JSON.stringify(data));
      if (alive) await mkdir(path.join(procDir, String(pid)), { recursive: true });
    },
  };
}

const wslOf = (folders: WslClaudeFolder[] | (() => Promise<WslClaudeFolder[]>)) => ({
  runningClaudeFolders: typeof folders === 'function' ? folders : async () => folders,
});

const strip = ({ claudeDir, procDir, distribution }: FakeDistribution): WslClaudeFolder => ({ distribution, claudeDir, procDir });

beforeEach(async () => {
  localClaudeDir = await tempDir('ai-client-claude-');
  localProcDir = await tempDir('ai-client-proc-');
  await mkdir(path.join(localClaudeDir, 'sessions'));
});

const check = (folders: WslClaudeFolder[] | (() => Promise<WslClaudeFolder[]>)) =>
  new ExternalSessionCheck({ claudeDir: localClaudeDir, procDir: localProcDir, wsl: wslOf(folders) });

describe('ExternalSessionCheck with WSL distributions', () => {
  // plan-windows_native/REQ-58, REQ-60
  it('gives the live session file of a distribution, alive by its own process table, with its distribution', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    await ubuntu.session(4242, { sessionId: 'wsl-live', cwd: '/home/me/demo', kind: 'interactive', status: 'busy', updatedAt: 1000 });
    const sessions = await check([strip(ubuntu)]).runningSessions([]);
    expect(sessions).toEqual([
      { pid: 4242, sessionId: 'wsl-live', cwd: '/home/me/demo', kind: 'interactive', status: 'busy', updatedAt: 1000, distribution: 'Ubuntu' },
    ]);
  });

  // plan-windows_native/REQ-60: the end of the terminal ends the session
  it('leaves out a distribution file whose process is not in that distribution process table', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    await ubuntu.session(4242, { sessionId: 'wsl-ended' }, false);
    // Alive in the local process table only: the distribution's own table decides.
    await mkdir(path.join(localProcDir, '4242'));
    expect(await check([strip(ubuntu)]).runningSessions([])).toEqual([]);
  });

  it('gives no distribution field to a file of the local Claude Code folder', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    await writeFile(path.join(localClaudeDir, 'sessions', '77.json'), JSON.stringify({ sessionId: 'local' }));
    await mkdir(path.join(localProcDir, '77'));
    const sessions = await check([strip(ubuntu)]).runningSessions([]);
    expect(sessions).toEqual([{ pid: 77, sessionId: 'local' }]);
  });

  // plan-windows_native/REQ-62: hosted pids are Windows pids
  it('does not apply the hosted pids to the files of a distribution', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    await ubuntu.session(4242, { sessionId: 'wsl-live' });
    expect([...(await check([strip(ubuntu)]).runningSessionIds([4242]))]).toEqual(['wsl-live']);
  });

  // plan-windows_native/REQ-59
  it('reads every running distribution and tags each file with its own distribution', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    const alpine = await fakeDistribution('Alpine');
    await ubuntu.session(10, { sessionId: 'u' });
    await alpine.session(10, { sessionId: 'a' });
    const sessions = await check([strip(ubuntu), strip(alpine)]).runningSessions([]);
    expect(sessions.map((s) => [s.sessionId, s.distribution]).sort()).toEqual([
      ['a', 'Alpine'],
      ['u', 'Ubuntu'],
    ]);
  });

  // plan-windows_native/REQ-62: the running-elsewhere check sees WSL sessions
  it('includes the WSL session ids in runningSessionIds', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    await ubuntu.session(5, { sessionId: 'wsl-id' });
    await writeFile(path.join(localClaudeDir, 'sessions', '6.json'), JSON.stringify({ sessionId: 'win-id' }));
    await mkdir(path.join(localProcDir, '6'));
    expect([...(await check([strip(ubuntu)]).runningSessionIds([]))].sort()).toEqual(['win-id', 'wsl-id']);
  });

  it('applies the name and data rules to distribution files', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    await ubuntu.session(1, { sessionId: 'ok', cwd: 7, kind: 'interactive', updatedAt: 'late' });
    await writeFile(path.join(ubuntu.claudeDir, 'sessions', '2.json'), '{not json');
    await mkdir(path.join(ubuntu.procDir, '2'));
    await ubuntu.session(3, { cwd: '/home/me' });
    await writeFile(path.join(ubuntu.claudeDir, 'sessions', '4.5a6b.json'), JSON.stringify({ sessionId: 'bad-name' }));
    await mkdir(path.join(ubuntu.procDir, '4'));
    expect(await check([strip(ubuntu)]).runningSessions([])).toEqual([{ pid: 1, sessionId: 'ok', kind: 'interactive', distribution: 'Ubuntu' }]);
  });

  it('gives no file of a distribution that has no sessions folder', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    expect(await check([{ ...strip(ubuntu), claudeDir: path.join(ubuntu.procDir, 'missing') }]).runningSessions([])).toEqual([]);
  });

  // plan-windows_native/REQ-66
  it('still gives the local files when the distribution folders cannot be found', async () => {
    await writeFile(path.join(localClaudeDir, 'sessions', '77.json'), JSON.stringify({ sessionId: 'local' }));
    await mkdir(path.join(localProcDir, '77'));
    const failing = check(() => Promise.reject(new Error('wsl.exe failed')));
    expect([...(await failing.runningSessionIds([]))]).toEqual(['local']);
    expect(await failing.runningSessions([])).toEqual([{ pid: 77, sessionId: 'local' }]);
  });

  // plan-windows_native/REQ-59: a distribution that stops leaves at the next call, one that starts joins
  it('reads the running distributions again at each call', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    const alpine = await fakeDistribution('Alpine');
    await ubuntu.session(1, { sessionId: 'u' });
    await alpine.session(1, { sessionId: 'a' });
    let running = [strip(ubuntu)];
    const checker = check(async () => running);
    expect([...(await checker.runningSessionIds([]))]).toEqual(['u']);
    running = [strip(alpine)];
    expect([...(await checker.runningSessionIds([]))]).toEqual(['a']);
  });

  // plan-windows_native/REQ-61
  it('writes nothing in the Claude Code folder of a distribution', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    await ubuntu.session(1, { sessionId: 'u' });
    const sessionsDir = path.join(ubuntu.claudeDir, 'sessions');
    const before = await Promise.all((await readdir(sessionsDir)).map(async (name) => [name, (await stat(path.join(sessionsDir, name))).mtimeMs]));
    await check([strip(ubuntu)]).runningSessions([]);
    const after = await Promise.all((await readdir(sessionsDir)).map(async (name) => [name, (await stat(path.join(sessionsDir, name))).mtimeMs]));
    expect(after).toEqual(before);
    expect(await readdir(ubuntu.claudeDir)).toEqual(['sessions']);
  });

  it('reads only the local folder without the WSL option', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    await ubuntu.session(1, { sessionId: 'u' });
    expect(await new ExternalSessionCheck({ claudeDir: localClaudeDir, procDir: localProcDir }).runningSessions([])).toEqual([]);
  });
});
