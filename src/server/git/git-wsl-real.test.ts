// plan-windows_native/REQ-79 against the real running default distribution, on Windows only: the git of a WSL project is
// the git of that distribution. Fixtures live in a folder under /tmp of the distribution; ~/.claude is never touched and
// no stopped distribution is started.
import { rm } from 'node:fs/promises';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { WslDistributionAccess } from '../wsl/wsl-distribution-access.js';
import { runningDistributions } from '../wsl/wsl-test-support.js';
import { registerChangesRoutes } from './changes-route.js';
import { git, repoWithCommit, tempFolder } from './git-fixtures.js';
import { GIT_MAX_OUTPUT_BYTES, GitCommandRejected, GitError, GitRunner } from './git-runner.js';
import { registerHistoryRoutes } from './history-route.js';
import { registerRepositoryRoute } from './repository-route.js';

const runningAtStart = runningDistributions();
const distribution = runningAtStart[0];
const PREFIX = '/tmp/ai-client-wsl-git-';
const GIT_CONFIG = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'commit.gpgsign=false'];

describe.runIf(distribution !== undefined)('git of a real running distribution', () => {
  const d = distribution!;
  const access = new WslDistributionAccess();
  const apps: FastifyInstance[] = [];
  let root: string;
  let repo: string;
  let windowsDir: string | undefined;

  /** Runs a shell script inside the distribution and gives its output; fails the test on a non-zero exit. */
  async function sh(script: string): Promise<string> {
    const result = await access.run(d, ['sh', '-c', script], { timeoutMs: 60_000 });
    if (result.exitCode !== 0) throw new Error(`script failed (${result.exitCode}): ${script}\n${result.stdout}`);
    return result.stdout;
  }
  const inRepo = (command: string) => sh(`cd '${repo}' && git ${GIT_CONFIG.join(' ')} ${command}`);

  function appWithRoutes(): FastifyInstance {
    const app = Fastify();
    apps.push(app);
    const runner = new GitRunner();
    registerRepositoryRoute(app, runner, { wsl: access });
    registerChangesRoutes(app, runner, { wsl: access });
    registerHistoryRoutes(app, runner, { wsl: access });
    return app;
  }
  const get = async (url: string) => {
    const response = await appWithRoutes().inject({ method: 'GET', url });
    return { status: response.statusCode, body: response.json() as Record<string, unknown> };
  };
  const query = (params: Record<string, string>) => new URLSearchParams(params).toString();

  beforeAll(async () => {
    root = (await sh(`mktemp -d ${PREFIX}XXXXXX`)).trim();
    expect(root.startsWith(PREFIX)).toBe(true);
    repo = `${root}/demo`;
    await sh(
      [
        `mkdir -p '${repo}/sub'`,
        `cd '${repo}'`,
        'git init -q -b main',
        "printf 'one\\n' > sub/file.txt",
        "printf 'readme\\n' > README.md",
        'git add .',
        `git ${GIT_CONFIG.join(' ')} commit -q -m first`,
        "printf 'two\\n' >> sub/file.txt",
        `git ${GIT_CONFIG.join(' ')} commit -q -am second`,
        // Uncommitted changes: one unstaged, one staged, one untracked.
        "printf 'changed\\n' >> README.md",
        "printf 'staged\\n' > staged.txt && git add staged.txt",
        "printf 'new\\n' > untracked.txt",
        `ln -s '${repo}' '${root}/link'`,
      ].join(' && '),
    );
  }, 120_000);

  afterEach(async () => {
    for (const app of apps.splice(0)) await app.close();
  });

  afterAll(async () => {
    if (root?.startsWith(PREFIX)) await sh(`rm -rf '${root}'`);
    if (windowsDir !== undefined) await rm(windowsDir, { recursive: true, force: true });
    expect(runningDistributions()).toEqual(runningAtStart);
  }, 60_000);

  describe('GitRunner in a distribution', () => {
    const runner = new GitRunner('git', { distribution: d });

    it('runs the git of the distribution in the Linux folder: same status and same root as there', async () => {
      expect(await runner.run(repo, ['status', '--porcelain'])).toBe(await inRepo('status --porcelain'));
      expect((await runner.run(`${repo}/sub`, ['rev-parse', '--show-toplevel'])).trim()).toBe(repo);
    }, 60_000);

    it('refuses a write command and does not run git', async () => {
      const before = await inRepo('rev-list --count HEAD');
      await expect(runner.run(repo, ['commit', '-am', 'nope'])).rejects.toBeInstanceOf(GitCommandRejected);
      await expect(runner.run(repo, ['status', '--output=/tmp/x'])).rejects.toBeInstanceOf(GitCommandRejected);
      expect(await inRepo('rev-list --count HEAD')).toBe(before);
    }, 60_000);

    it('a missing folder gives folder_not_found', async () => {
      await expect(runner.run(`${root}/missing`, ['status'])).rejects.toMatchObject({ kind: 'folder_not_found', message: 'The folder does not exist.' });
    }, 60_000);

    it('a git that the distribution does not have gives not_installed', async () => {
      const missing = new GitRunner('ai-client-no-such-git', { distribution: d });
      await expect(missing.run(repo, ['status'])).rejects.toMatchObject({ kind: 'not_installed', message: 'git is not installed.' });
    }, 60_000);

    it('a git failure gives failed, with the English message of git and its exit code', async () => {
      const error = await runner.run(root, ['log']).catch((caught: unknown) => caught);
      expect(error).toBeInstanceOf(GitError);
      expect(error).toMatchObject({ kind: 'failed', exitCode: 128 });
      expect((error as GitError).message).toMatch(/not a git repository/);
    }, 60_000);

    it('an unknown distribution gives failed', async () => {
      const unknown = new GitRunner('git', { distribution: 'AiClientNoSuchDistribution' });
      await expect(unknown.run('/tmp', ['status'])).rejects.toMatchObject({ kind: 'failed' });
      expect(runningDistributions()).toEqual(runningAtStart);
    }, 60_000);

    it('no GIT_* variable of the server reaches git', async () => {
      const saved = process.env.GIT_DIR;
      process.env.GIT_DIR = '/nonexistent/ai-client-git-dir';
      try {
        expect((await runner.run(repo, ['rev-parse', '--show-toplevel'])).trim()).toBe(repo);
      } finally {
        if (saved === undefined) delete process.env.GIT_DIR;
        else process.env.GIT_DIR = saved;
      }
    }, 60_000);

    it('an output over 5 MB gives output_too_large; runCapped gives its first 5 MB, truncated', async () => {
      await sh(`cd '${root}' && head -c 6000000 /dev/zero | tr '\\0' 'a' | fold -w 100 > big.txt`);
      const args = ['diff', '--no-index', '--', '/dev/null', `${root}/big.txt`];
      await expect(runner.run(repo, args, { successExitCodes: [1] })).rejects.toMatchObject({ kind: 'output_too_large' });
      const capped = await runner.runCapped(repo, args, { successExitCodes: [1] });
      expect(capped.truncated).toBe(true);
      expect(Buffer.byteLength(capped.output)).toBeLessThanOrEqual(GIT_MAX_OUTPUT_BYTES);
      expect(Buffer.byteLength(capped.output)).toBeGreaterThan(GIT_MAX_OUTPUT_BYTES * 0.9);
    }, 120_000);
  });

  describe('git routes with the environment of the distribution', () => {
    it('GET /api/git/repository gives the repository of the Linux folder, root as a Linux path', async () => {
      const { status, body } = await get(`/api/git/repository?${query({ path: `${repo}/`, environment: d })}`);
      expect(status).toBe(200);
      expect(body).toEqual({ status: 'repositories', repositories: [{ root: repo, name: 'demo', path: '.', branch: { kind: 'branch', name: 'main' } }] });
      const below = await get(`/api/git/repository?${query({ path: `${repo}/sub`, environment: d })}`);
      expect(below.body).toMatchObject({ status: 'repositories', repositories: [{ root: repo, name: 'demo', path: '..' }] });
    }, 60_000);

    it('GET /api/git/repository resolves a symbolic link inside the distribution', async () => {
      const { body } = await get(`/api/git/repository?${query({ path: `${root}/link`, environment: d })}`);
      expect(body).toMatchObject({ status: 'repositories', repositories: [{ root: repo, name: 'demo' }] });
    }, 60_000);

    it('GET /api/git/repository on a plain folder of the distribution finds the repository below it', async () => {
      const { body } = await get(`/api/git/repository?${query({ path: root, environment: d })}`);
      expect(body).toMatchObject({ status: 'repositories', repositories: [{ root: repo, name: 'demo', path: 'demo' }] });
    }, 60_000);

    it('GET /api/git/changes gives the changes that git status shows in the distribution', async () => {
      const { status, body } = await get(`/api/git/changes?${query({ path: repo, environment: d })}`);
      expect(status).toBe(200);
      const changes = body.changes as { group: string; kind: string; path: string }[];
      expect(changes.map(({ group, kind, path: file }) => `${group}:${kind}:${file}`).sort()).toEqual(
        ['staged:added:staged.txt', 'unstaged:modified:README.md', 'unstaged:untracked:untracked.txt'].sort(),
      );
      const porcelain = (await inRepo('status --porcelain')).split('\n').filter(Boolean).map((line) => line.slice(3)).sort();
      expect(changes.map((change) => change.path).sort()).toEqual(porcelain);
    }, 60_000);

    it('GET /api/git/diff gives the diff of a changed file in the distribution', async () => {
      const { status, body } = await get(`/api/git/diff?${query({ path: repo, group: 'unstaged', file: 'README.md', environment: d })}`);
      expect(status).toBe(200);
      expect(body.binary).toBe(false);
      expect(body.lines).toEqual(expect.arrayContaining([{ kind: 'added', text: 'changed' }, { kind: 'context', text: 'readme' }]));
    }, 60_000);

    it('GET /api/git/history gives the commits that git log shows in the distribution', async () => {
      const { status, body } = await get(`/api/git/history?${query({ path: repo, environment: d })}`);
      expect(status).toBe(200);
      const commits = body.commits as { hash: string; message: string }[];
      expect(commits.map((commit) => commit.hash)).toEqual((await inRepo('log --format=%H')).trim().split('\n'));
      expect(commits.map((commit) => commit.message)).toEqual(['second', 'first']);
      expect(body.hasMore).toBe(false);
    }, 60_000);

    it('GET /api/git/commit-files and /api/git/commit-diff read a commit in the distribution', async () => {
      const head = (await inRepo('rev-parse HEAD')).trim();
      const files = await get(`/api/git/commit-files?${query({ path: repo, hash: head, environment: d })}`);
      expect(files.status).toBe(200);
      expect(files.body.files).toEqual([expect.objectContaining({ path: 'sub/file.txt' })]);
      const diff = await get(`/api/git/commit-diff?${query({ path: repo, hash: head, file: 'sub/file.txt', environment: d })}`);
      expect(diff.status).toBe(200);
      expect(diff.body.lines).toEqual(expect.arrayContaining([{ kind: 'added', text: 'two' }]));
    }, 60_000);

    it('a repository on a Windows drive, opened by its /mnt path, gives its root as that Linux path', async () => {
      windowsDir = await tempFolder('ai-client-wsl-git-mnt-');
      const windowsRepo = await repoWithCommit(windowsDir, 'drive-demo');
      git(windowsRepo, 'config', 'core.autocrlf', 'false');
      const linux = `/mnt/${windowsRepo[0]!.toLowerCase()}${windowsRepo.slice(2).replaceAll('\\', '/')}`;
      const { status, body } = await get(`/api/git/repository?${query({ path: linux, environment: d })}`);
      expect(status).toBe(200);
      expect(body).toMatchObject({ status: 'repositories', repositories: [{ root: linux, name: 'drive-demo', path: '.' }] });
      expect(path.isAbsolute(windowsRepo)).toBe(true);
    }, 60_000);

    it('a path that is not an absolute Linux path, with a distribution, gives 400 invalid_path', async () => {
      for (const url of ['/api/git/repository', '/api/git/changes', '/api/git/history']) {
        expect(await get(`${url}?${query({ path: 'C:\\work\\demo', environment: d })}`)).toEqual({ status: 400, body: { error: 'invalid_path' } });
      }
    }, 60_000);

    it('an environment that is not a distribution name gives 400 invalid_environment', async () => {
      const head = (await inRepo('rev-parse HEAD')).trim();
      const requests: [string, Record<string, string>][] = [
        ['/api/git/repository', {}],
        ['/api/git/changes', {}],
        ['/api/git/diff', { group: 'unstaged', file: 'README.md' }],
        ['/api/git/history', {}],
        ['/api/git/commit-files', { hash: head }],
        ['/api/git/commit-diff', { hash: head, file: 'sub/file.txt' }],
      ];
      for (const [url, params] of requests) {
        const response = await get(`${url}?${query({ path: repo, ...params, environment: 'bad name' })}`);
        expect(response, url).toEqual({ status: 400, body: { error: 'invalid_environment' } });
      }
    }, 60_000);
  });
});
