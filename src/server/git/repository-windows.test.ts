// plan-windows_native/REQ-7: repository roots on Windows match the session folder in its Windows form.
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { windowsFolderForm } from '../folders/windows-folder-form.js';
import { repoWithCommit, tempFolder } from './git-fixtures.js';
import { GitRunner } from './git-runner.js';
import { detectRepositories } from './repository-detection.js';
import { lookupRepository } from './repository-lookup.js';

let dir: string;
let repo: string;
let repoForm: string;
const runner = new GitRunner();

/** `folder` with a lower-case drive letter and path, and forward slashes. */
const loose = (folder: string) => folder.replaceAll('\\', '/').toLowerCase();

describe.runIf(process.platform === 'win32')('git repositories on Windows', () => {
  beforeAll(async () => {
    dir = await tempFolder('ai-client-repo-win-');
    await mkdir(path.join(dir, 'Workspace'));
    repo = await repoWithCommit(path.join(dir, 'Workspace'), 'Demo');
    repoForm = await windowsFolderForm(repo);
  });

  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  describe('lookupRepository', () => {
    it('gives the root in its Windows form: backslashes, drive letter in upper case, case as on disk', async () => {
      const result = await lookupRepository(runner, repo);
      expect(result).toEqual({ status: 'repository', root: repoForm, branch: { kind: 'branch', name: 'main' } });
      expect(repoForm).toMatch(/^[A-Z]:\\/);
      expect(repoForm).not.toContain('/');
    });

    it('gives the same root for a subfolder typed in another case with forward slashes', async () => {
      expect(await lookupRepository(runner, `${loose(repo)}/sub`)).toMatchObject({ status: 'repository', root: repoForm });
    });
  });

  describe('detectRepositories', () => {
    it('a repository folder gives its root in its Windows form, its name and path "."', async () => {
      const result = await detectRepositories(runner, repo);
      expect(result.status).toBe('repositories');
      if (result.status !== 'repositories') return;
      expect(result.repositories.map(({ root, name, path: relative }) => ({ root, name, path: relative }))).toEqual([
        { root: repoForm, name: 'Demo', path: '.' },
      ]);
    });

    it('a plain folder above the repository finds it, with the root in its Windows form', async () => {
      const result = await detectRepositories(runner, path.join(dir, 'Workspace'));
      expect(result.status).toBe('repositories');
      if (result.status !== 'repositories') return;
      expect(result.repositories.map(({ root, name }) => ({ root, name }))).toEqual([{ root: repoForm, name: 'Demo' }]);
    });

    it('a subfolder typed in another case gives the root as the disk has it', async () => {
      const result = await detectRepositories(runner, `${loose(repo)}/sub`);
      expect(result.status).toBe('repositories');
      if (result.status !== 'repositories') return;
      expect(result.repositories.map(({ root, name }) => ({ root, name }))).toEqual([{ root: repoForm, name: 'Demo' }]);
    });
  });
});
