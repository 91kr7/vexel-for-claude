// Tests of plan-remote_access, batch remote-access-settings: PrivateFiles spec.
import { chmod, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { tempDir } from '../test-support.js';
import { PrivateFiles } from './private-files.js';

let root: string;
let dataDir: string;
let folder: string;
let files: PrivateFiles;

beforeEach(async () => {
  root = await tempDir('ai-client-private-files-');
  dataDir = path.join(root, 'data');
  folder = path.join(dataDir, 'remote-access');
  files = new PrivateFiles(dataDir);
});

afterEach(() => rm(root, { recursive: true, force: true }));

const modeOf = async (target: string) => ((await stat(target)).mode & 0o777).toString(8);

describe('PrivateFiles', () => {
  // spec PrivateFiles: undefined with no folder and with no file
  it('reads undefined when the folder or the file is missing', async () => {
    expect(await files.read('a.json')).toBeUndefined();
    await files.write('b.json', 'b');
    expect(await files.read('a.json')).toBeUndefined();
  });

  // spec PrivateFiles: any other read error rejects
  it('rejects a read that fails for another reason', async () => {
    await mkdir(path.join(folder, 'a.json'), { recursive: true });
    await expect(files.read('a.json')).rejects.toThrow();
  });

  // plan-remote_access/REQ-16
  it('creates the missing folders, with mode 700 for the private one and 600 for the file', async () => {
    await files.write('a.json', 'text è');
    expect(await files.read('a.json')).toBe('text è');
    expect(await modeOf(folder)).toBe('700');
    expect(await modeOf(path.join(folder, 'a.json'))).toBe('600');
  });

  // plan-remote_access/REQ-16
  it('narrows a folder and a file that existed with wider modes', async () => {
    await mkdir(folder, { recursive: true });
    await chmod(folder, 0o755);
    await writeFile(path.join(folder, 'a.json'), 'old');
    await chmod(path.join(folder, 'a.json'), 0o644);
    await files.write('a.json', 'new');
    expect(await modeOf(folder)).toBe('700');
    expect(await modeOf(path.join(folder, 'a.json'))).toBe('600');
    expect(await files.read('a.json')).toBe('new');
  });

  // spec PrivateFiles: a reader never sees a half-written file; each file is 600 from its creation
  it('replaces the whole file at once, and no file is ever wider than 600 during a write', async () => {
    const contents = ['a', 'b'].map((letter) => letter.repeat(4_000_000));
    await files.write('a.json', contents[0]!);
    let writing = true;
    const writes = (async () => {
      for (let round = 0; round < 10; round += 1) await files.write('a.json', contents[round % 2]!);
      writing = false;
    })();
    const modes = new Set<string>();
    let whole = true;
    while (writing) {
      const seen = await readFile(path.join(folder, 'a.json'), 'utf8');
      whole &&= contents.includes(seen);
      for (const name of await readdir(folder)) {
        const mode = await modeOf(path.join(folder, name)).catch(() => undefined);
        if (mode !== undefined) modes.add(mode);
      }
    }
    await writes;
    expect(whole).toBe(true);
    expect([...modes]).toEqual(['600']);
    expect(await readdir(folder)).toEqual(['a.json']);
  });

  // spec PrivateFiles: a failed write rejects, leaves what was there and no temporary file
  it('rejects a write that cannot replace the target, and leaves no temporary file', async () => {
    await mkdir(path.join(folder, 'a.json', 'inside'), { recursive: true });
    await expect(files.write('a.json', 'new')).rejects.toThrow();
    expect(await readdir(folder)).toEqual(['a.json']);
    expect(await readdir(path.join(folder, 'a.json'))).toEqual(['inside']);
  });
});
