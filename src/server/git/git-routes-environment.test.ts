// The `environment` of the git routes (plan-windows_native/REQ-79, REQ-88): on a Windows backend (options.wsl) a distribution
// runs its own git; without options.wsl the environment is ignored. Fake runners: these run on every platform.
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { registerChangesRoutes } from './changes-route.js';
import { registerHistoryRoutes } from './history-route.js';
import { registerRepositoryRoute } from './repository-route.js';

const HASH = 'a'.repeat(40);
// An existing empty folder: the repository lookup checks the folder before it runs git.
let LOCAL: string;

beforeAll(async () => {
  LOCAL = await mkdtemp(path.join(os.tmpdir(), 'ai-client-git-routes-env-'));
});

afterAll(async () => {
  await rm(LOCAL, { recursive: true, force: true });
});
const apps: FastifyInstance[] = [];

const fakeRunner = () => ({ run: vi.fn(async () => ''), runCapped: vi.fn(async () => ({ output: '', truncated: false })) });
const fakeWsl = () => ({ run: vi.fn(async (_distribution: string, command: string[]) => ({ stdout: `${command.at(-1)}\n`, exitCode: 0 })) });

function appOf(runner: ReturnType<typeof fakeRunner>, options: Parameters<typeof registerRepositoryRoute>[2]): FastifyInstance {
  const app = Fastify();
  apps.push(app);
  registerRepositoryRoute(app, runner, options);
  registerChangesRoutes(app, runner, options);
  registerHistoryRoutes(app, runner, options);
  return app;
}

/** Each git route with valid parameters besides `path` and `environment`. */
const ROUTES: [string, Record<string, string>][] = [
  ['/api/git/repository', {}],
  ['/api/git/changes', {}],
  ['/api/git/diff', { group: 'unstaged', file: 'a.txt' }],
  ['/api/git/history', {}],
  ['/api/git/commit-files', { hash: HASH }],
  ['/api/git/commit-diff', { hash: HASH, file: 'a.txt' }],
];
const urlOf = (route: string, params: Record<string, string>) => `${route}?${new URLSearchParams(params).toString()}`;
const foldersOf = (runner: ReturnType<typeof fakeRunner>) =>
  [...runner.run.mock.calls, ...runner.runCapped.mock.calls].map((call) => (call as unknown[])[0]);

afterEach(async () => {
  for (const app of apps.splice(0)) await app.close();
});

describe('git routes on a Windows backend (options.wsl)', () => {
  // The repository route reads the folder through \\wsl.localhost first: the real distribution test covers it.
  it.each(ROUTES.slice(1))('%s with a distribution runs the git of that distribution in the Linux folder', async (route, params) => {
    const local = fakeRunner();
    const ubuntu = fakeRunner();
    const distributionRunner = vi.fn(() => ubuntu);
    const app = appOf(local, { wsl: fakeWsl(), distributionRunner });
    await app.inject({ method: 'GET', url: urlOf(route, { ...params, path: '/home/me/demo/', environment: 'Ubuntu' }) });
    expect(distributionRunner).toHaveBeenCalledWith('Ubuntu');
    expect(local.run).not.toHaveBeenCalled();
    expect(local.runCapped).not.toHaveBeenCalled();
    expect(foldersOf(ubuntu)[0]).toBe('/home/me/demo');
  });

  it.each(ROUTES)('%s with "Windows" or no environment runs the local git', async (route, params) => {
    for (const environment of ['Windows', undefined]) {
      const local = fakeRunner();
      const distributionRunner = vi.fn(() => fakeRunner());
      const app = appOf(local, { wsl: fakeWsl(), distributionRunner });
      const query = environment === undefined ? { ...params, path: LOCAL } : { ...params, path: LOCAL, environment };
      await app.inject({ method: 'GET', url: urlOf(route, query) });
      expect(distributionRunner).not.toHaveBeenCalled();
      expect(foldersOf(local).length).toBeGreaterThan(0);
    }
  });

  it.each(ROUTES)('%s with an invalid environment answers 400 invalid_environment and runs no git', async (route, params) => {
    const local = fakeRunner();
    const distributionRunner = vi.fn(() => fakeRunner());
    const response = await appOf(local, { wsl: fakeWsl(), distributionRunner }).inject({
      method: 'GET',
      url: urlOf(route, { ...params, path: '/home/me/demo', environment: 'bad name' }),
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: 'invalid_environment' });
    expect(distributionRunner).not.toHaveBeenCalled();
    expect(foldersOf(local)).toEqual([]);
  });

  it.each(ROUTES)('%s with a distribution and a path that is not an absolute Linux path answers 400 invalid_path', async (route, params) => {
    for (const bad of ['relative/demo', 'C:\\work\\demo']) {
      const response = await appOf(fakeRunner(), { wsl: fakeWsl(), distributionRunner: () => fakeRunner() }).inject({
        method: 'GET',
        url: urlOf(route, { ...params, path: bad, environment: 'Ubuntu' }),
      });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toEqual({ error: 'invalid_path' });
    }
  });
});

describe('git routes without options.wsl (Linux, macOS)', () => {
  it.each(ROUTES)('%s ignores the environment: the local git runs, never an error for it', async (route, params) => {
    for (const environment of ['Ubuntu', 'bad name', 'Windows']) {
      const local = fakeRunner();
      const response = await appOf(local, {}).inject({ method: 'GET', url: urlOf(route, { ...params, path: LOCAL, environment }) });
      expect(response.json()).not.toEqual({ error: 'invalid_environment' });
      expect(foldersOf(local).length).toBeGreaterThan(0);
    }
  });
});
