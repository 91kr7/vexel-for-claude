// SessionHistory with the WSL option: plan-windows_native/REQ-58, REQ-60, REQ-61.
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { tempDir } from '../test-support.js';
import type { WslClaudeFolder } from '../wsl/wsl-distribution-access.js';
import { SessionHistory } from './session-history.js';

let localClaudeDir: string;

const line = (entry: object) => `${JSON.stringify(entry)}\n`;
const user = (cwd: string, content: string) => line({ type: 'user', cwd, message: { role: 'user', content } });

async function writeSession(claudeDir: string, project: string, id: string, content: string): Promise<void> {
  const folder = path.join(claudeDir, 'projects', project);
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, `${id}.jsonl`), content);
}

async function fakeDistribution(name: string): Promise<WslClaudeFolder> {
  const root = await tempDir(`ai-client-wsl-${name}-`);
  const claudeDir = path.join(root, 'home', 'me', '.claude');
  await mkdir(claudeDir, { recursive: true });
  return { distribution: name, claudeDir, procDir: path.join(root, 'proc') };
}

const historyWith = (folders: WslClaudeFolder[] | (() => Promise<WslClaudeFolder[]>)) =>
  new SessionHistory({
    claudeDir: localClaudeDir,
    wsl: { runningClaudeFolders: typeof folders === 'function' ? folders : async () => folders },
  });

beforeEach(async () => {
  localClaudeDir = await tempDir('ai-client-claude-');
});

describe('SessionHistory.get with WSL distributions', () => {
  // plan-windows_native/REQ-58: the label and the resumable mark of a WSL entry
  it('finds a session saved in the Claude Code folder of a running distribution, with its Linux folder unchanged', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    await writeSession(ubuntu.claudeDir, '-home-me-demo', 'wsl-1', user('/home/me/demo', 'Fix the bug'));
    const session = await historyWith([ubuntu]).get('wsl-1');
    expect(session).toMatchObject({ id: 'wsl-1', folder: '/home/me/demo', firstUserMessage: 'Fix the bug' });
  });

  it('prefers the session of the local folder', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    await writeSession(localClaudeDir, 'C--Work-demo', 'same', user('C:\\Work\\demo', 'local'));
    await writeSession(ubuntu.claudeDir, '-home-me-demo', 'same', user('/home/me/demo', 'wsl'));
    expect((await historyWith([ubuntu]).get('same'))?.firstUserMessage).toBe('local');
  });

  it('searches the distributions in their order', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    const alpine = await fakeDistribution('Alpine');
    await writeSession(alpine.claudeDir, '-root-demo', 'twice', user('/root/demo', 'alpine'));
    await writeSession(ubuntu.claudeDir, '-home-me-demo', 'twice', user('/home/me/demo', 'ubuntu'));
    expect((await historyWith([ubuntu, alpine]).get('twice'))?.firstUserMessage).toBe('ubuntu');
    expect((await historyWith([alpine, ubuntu]).get('twice'))?.firstUserMessage).toBe('alpine');
  });

  it('gives undefined when no folder has the session', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    expect(await historyWith([ubuntu]).get('missing')).toBeUndefined();
  });

  it('gives undefined, with no error, when the distribution folders cannot be found', async () => {
    expect(await historyWith(() => Promise.reject(new Error('wsl.exe failed'))).get('missing')).toBeUndefined();
  });

  it('gives undefined for an id with other characters, and asks no distribution', async () => {
    let asked = 0;
    const history = historyWith(async () => (asked++, []));
    expect(await history.get('../x')).toBeUndefined();
    expect(asked).toBe(0);
  });

  it('keeps list() on the local folder only', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    await writeSession(ubuntu.claudeDir, '-home-me-demo', 'wsl-1', user('/home/me/demo', 'Fix the bug'));
    await writeSession(localClaudeDir, 'C--Work-demo', 'win-1', user('C:\\Work\\demo', 'Windows'));
    expect((await historyWith([ubuntu]).list()).map((s) => s.id)).toEqual(['win-1']);
  });

  // plan-windows_native/REQ-61
  it('writes nothing in the Claude Code folder of the distribution', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    await writeSession(ubuntu.claudeDir, '-home-me-demo', 'wsl-1', user('/home/me/demo', 'Fix the bug'));
    const before = await readdir(ubuntu.claudeDir, { recursive: true });
    await historyWith([ubuntu]).get('wsl-1');
    expect((await readdir(ubuntu.claudeDir, { recursive: true })).sort()).toEqual(before.sort());
  });
});
