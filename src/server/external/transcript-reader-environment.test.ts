// TranscriptReader.locate with the environment of the session, plan-windows_native/REQ-82: a WSL session is read only in
// the Claude Code folder of its distribution. Fake distributions are temp folders: runs on every platform.
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tempDir } from '../test-support.js';
import type { WslClaudeFolder } from '../wsl/wsl-distribution-access.js';
import { TranscriptReader } from './transcript-reader.js';

let localClaudeDir: string;
const dirs: string[] = [];

async function writeTranscript(claudeDir: string, project: string, id: string): Promise<string> {
  const file = path.join(claudeDir, 'projects', project, `${id}.jsonl`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify({ type: 'user', message: { role: 'user', content: 'hi' } })}\n`);
  return file;
}

async function fakeDistribution(name: string): Promise<WslClaudeFolder> {
  const root = await tempDir(`ai-client-wsl-env-${name}-`);
  dirs.push(root);
  const claudeDir = path.join(root, 'home', 'me', '.claude');
  await mkdir(claudeDir, { recursive: true });
  return { distribution: name, claudeDir, procDir: path.join(root, 'proc') };
}

const readerWith = (folders: WslClaudeFolder[]) => {
  const runningClaudeFolders = vi.fn(async () => folders);
  return { reader: new TranscriptReader({ claudeDir: localClaudeDir, wsl: { runningClaudeFolders } }), runningClaudeFolders };
};

beforeEach(async () => {
  localClaudeDir = await tempDir('ai-client-claude-env-');
  dirs.push(localClaudeDir);
});

afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});

describe('TranscriptReader.locate with an environment', () => {
  it('a distribution: the transcript of the project folder of the Linux cwd in that distribution', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    const file = await writeTranscript(ubuntu.claudeDir, '-home-me-demo', 'wsl-1');
    expect(await readerWith([ubuntu]).reader.locate('/home/me/demo', 'wsl-1', 'Ubuntu')).toBe(file);
  });

  it('a distribution: falls back to any project folder of that distribution', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    const file = await writeTranscript(ubuntu.claudeDir, '-home-me-other', 'wsl-1');
    expect(await readerWith([ubuntu]).reader.locate('/home/me/demo', 'wsl-1', 'Ubuntu')).toBe(file);
  });

  it('a distribution: neither the local folder nor another distribution is read', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    const debian = await fakeDistribution('Debian');
    await writeTranscript(localClaudeDir, '-home-me-demo', 'same');
    const inDebian = await writeTranscript(debian.claudeDir, '-home-me-demo', 'same');
    const { reader } = readerWith([debian, ubuntu]);
    expect(await reader.locate('/home/me/demo', 'same', 'Ubuntu')).toBeUndefined();
    expect(await reader.locate('/home/me/demo', 'same', 'Debian')).toBe(inDebian);
  });

  it('a distribution that is not running (not in the running folders) gives undefined', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    await writeTranscript(ubuntu.claudeDir, '-home-me-demo', 'wsl-1');
    expect(await readerWith([ubuntu]).reader.locate('/home/me/demo', 'wsl-1', 'Debian')).toBeUndefined();
  });

  it('"Windows" or no environment: the local folder first, as before', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    await writeTranscript(ubuntu.claudeDir, '-home-me-demo', 'same');
    const local = await writeTranscript(localClaudeDir, 'any', 'same');
    const { reader } = readerWith([ubuntu]);
    expect(await reader.locate('/home/me/demo', 'same', 'Windows')).toBe(local);
    expect(await reader.locate('/home/me/demo', 'same')).toBe(local);
  });

  it('without options.wsl the environment is ignored: the local folder is read', async () => {
    const local = await writeTranscript(localClaudeDir, '-home-me-demo', 'linux-1');
    const reader = new TranscriptReader({ claudeDir: localClaudeDir });
    expect(await reader.locate('/home/me/demo', 'linux-1', 'Ubuntu')).toBe(local);
  });

  it('a session id with other characters gives undefined, also in a distribution', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    expect(await readerWith([ubuntu]).reader.locate('/home/me/demo', '../evil', 'Ubuntu')).toBeUndefined();
  });
});
