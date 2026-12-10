// TranscriptReader with the WSL option: plan-windows_native/REQ-58, REQ-61.
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { tempDir } from '../test-support.js';
import type { WslClaudeFolder } from '../wsl/wsl-distribution-access.js';
import { subagentFileOf, subagentFilesOf, TranscriptReader } from './transcript-reader.js';

let localClaudeDir: string;

async function writeTranscript(claudeDir: string, project: string, id: string): Promise<string> {
  const file = path.join(claudeDir, 'projects', project, `${id}.jsonl`);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify({ type: 'user', message: { role: 'user', content: 'hi' } })}\n`);
  return file;
}

async function fakeDistribution(name: string): Promise<WslClaudeFolder> {
  const root = await tempDir(`ai-client-wsl-${name}-`);
  const claudeDir = path.join(root, 'home', 'me', '.claude');
  await mkdir(claudeDir, { recursive: true });
  return { distribution: name, claudeDir, procDir: path.join(root, 'proc') };
}

const readerWith = (folders: WslClaudeFolder[] | (() => Promise<WslClaudeFolder[]>)) =>
  new TranscriptReader({
    claudeDir: localClaudeDir,
    wsl: { runningClaudeFolders: typeof folders === 'function' ? folders : async () => folders },
  });

beforeEach(async () => {
  localClaudeDir = await tempDir('ai-client-claude-');
});

describe('TranscriptReader.locate with WSL distributions', () => {
  // plan-windows_native/REQ-58: the live conversation of a WSL entry
  it('finds the transcript in the project folder of the Linux cwd, in a running distribution', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    const file = await writeTranscript(ubuntu.claudeDir, '-home-me-demo', 'wsl-1');
    expect(await readerWith([ubuntu]).locate('/home/me/demo', 'wsl-1')).toBe(file);
  });

  it('falls back to any project folder of the distribution', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    const file = await writeTranscript(ubuntu.claudeDir, '-home-me-other', 'wsl-1');
    expect(await readerWith([ubuntu]).locate('/home/me/demo', 'wsl-1')).toBe(file);
  });

  it('prefers a transcript of the local folder', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    await writeTranscript(ubuntu.claudeDir, '-home-me-demo', 'same');
    const local = await writeTranscript(localClaudeDir, 'any', 'same');
    expect(await readerWith([ubuntu]).locate('/home/me/demo', 'same')).toBe(local);
  });

  it('searches the distributions in their order', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    const alpine = await fakeDistribution('Alpine');
    const inUbuntu = await writeTranscript(ubuntu.claudeDir, '-home-me-demo', 'twice');
    const inAlpine = await writeTranscript(alpine.claudeDir, '-home-me-demo', 'twice');
    expect(await readerWith([ubuntu, alpine]).locate('/home/me/demo', 'twice')).toBe(inUbuntu);
    expect(await readerWith([alpine, ubuntu]).locate('/home/me/demo', 'twice')).toBe(inAlpine);
  });

  it('gives undefined when no folder has the transcript, or the distribution folders cannot be found', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    expect(await readerWith([ubuntu]).locate('/home/me/demo', 'missing')).toBeUndefined();
    expect(await readerWith(() => Promise.reject(new Error('wsl.exe failed'))).locate('/home/me/demo', 'missing')).toBeUndefined();
  });

  it('gives undefined for a session id with other characters', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    expect(await readerWith([ubuntu]).locate('/home/me/demo', '../wsl-1')).toBeUndefined();
  });

  it('lets the subagent functions work on the transcript of the distribution', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    await writeTranscript(ubuntu.claudeDir, '-home-me-demo', 'wsl-1');
    const subagents = path.join(ubuntu.claudeDir, 'projects', '-home-me-demo', 'wsl-1', 'subagents');
    await mkdir(subagents, { recursive: true });
    await writeFile(path.join(subagents, 'agent-a1.jsonl'), '');
    const file = await readerWith([ubuntu]).locate('/home/me/demo', 'wsl-1');
    expect(await subagentFilesOf(file!)).toEqual([path.join(subagents, 'agent-a1.jsonl')]);
    expect(await subagentFileOf(file!, 'agent-a1')).toBe(path.join(subagents, 'agent-a1.jsonl'));
  });

  // plan-windows_native/REQ-61
  it('writes nothing in the Claude Code folder of the distribution', async () => {
    const ubuntu = await fakeDistribution('Ubuntu');
    const file = await writeTranscript(ubuntu.claudeDir, '-home-me-demo', 'wsl-1');
    const before = (await readdir(ubuntu.claudeDir, { recursive: true })).sort();
    const reader = readerWith([ubuntu]);
    await reader.readFrom((await reader.locate('/home/me/demo', 'wsl-1'))!, 0);
    expect(file).toBeDefined();
    expect((await readdir(ubuntu.claudeDir, { recursive: true })).sort()).toEqual(before);
  });
});
