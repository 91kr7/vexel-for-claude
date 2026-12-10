// StartSessionRoute with environments: plan-windows_native/REQ-68, REQ-69, REQ-75.
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tempDir } from '../test-support.js';
import type { Session } from './session-registry.js';
import { registerStartSessionRoute } from './start-session-route.js';

interface Setup {
  app: FastifyInstance;
  start: ReturnType<typeof vi.fn>;
  isFolder: ReturnType<typeof vi.fn>;
  setName: ReturnType<typeof vi.fn>;
}

const apps: FastifyInstance[] = [];
afterEach(async () => {
  for (const app of apps.splice(0)) await app.close();
});

async function setup(options: { wsl: boolean; folders?: string[] }): Promise<Setup> {
  const start = vi.fn((_cwd: string, _resume?: unknown, _environment?: string) => ({ id: 'hosted-1' }) as unknown as Session);
  const isFolder = vi.fn(async (distribution: string, folder: string) => (options.folders ?? []).includes(`${distribution}:${folder}`));
  const setName = vi.fn();
  const app = Fastify();
  registerStartSessionRoute(app, {
    registry: { start },
    tracker: { claudeSessionId: () => undefined },
    names: { set: setName },
    ...(options.wsl ? { wsl: { isFolder } } : {}),
  });
  await app.ready();
  apps.push(app);
  return { app, start, isFolder, setName };
}

const post = (app: FastifyInstance, payload: object) => app.inject({ method: 'POST', url: '/api/sessions', payload });

describe('POST /api/sessions with a WSL distribution (Windows backend)', { timeout: 30_000 }, () => {
  it('starts the session in the chosen distribution, in the Linux folder form of the path', async () => {
    const { app, start, isFolder } = await setup({ wsl: true, folders: ['Ubuntu:/home/me/demo'] });
    const response = await post(app, { path: '/home//me/demo/', environment: 'Ubuntu' });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({ id: 'hosted-1' });
    expect(isFolder).toHaveBeenCalledWith('Ubuntu', '/home/me/demo');
    expect(start).toHaveBeenCalledTimes(1);
    expect(start.mock.calls[0]![0]).toBe('/home/me/demo');
    expect(start.mock.calls[0]![1]).toBeUndefined();
    expect(start.mock.calls[0]![2]).toBe('Ubuntu');
  });

  it.each([
    ['\\\\wsl.localhost\\Ubuntu\\home\\me\\demo', undefined],
    ['\\\\wsl$\\Ubuntu\\home\\me\\demo\\', undefined],
    ['//wsl.localhost/Ubuntu/home/me/demo', 'Windows'],
  ])('a %s path with environment %s starts inside that distribution, in its Linux path', async (path, environment) => {
    const { app, start, isFolder } = await setup({ wsl: true, folders: ['Ubuntu:/home/me/demo'] });
    const response = await post(app, { path, ...(environment ? { environment } : {}) });
    expect(response.statusCode).toBe(201);
    expect(isFolder).toHaveBeenCalledWith('Ubuntu', '/home/me/demo');
    expect(start.mock.calls[0]![0]).toBe('/home/me/demo');
    expect(start.mock.calls[0]![2]).toBe('Ubuntu');
  });

  it('404 folder_not_found when the folder is not a folder of the distribution, and no session starts', async () => {
    const { app, start } = await setup({ wsl: true, folders: [] });
    const response = await post(app, { path: '/home/me/missing', environment: 'Ubuntu' });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: 'folder_not_found' });
    expect(start).not.toHaveBeenCalled();
  });

  it.each(['home/me/demo', 'C:\\Users\\me', '\\\\wsl.localhost\\Ubuntu\\home'])('400 invalid_path for %s in a distribution, and nothing is checked', async (path) => {
    const { app, start, isFolder } = await setup({ wsl: true, folders: ['Ubuntu:/home'] });
    const response = await post(app, { path, environment: 'Ubuntu' });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: 'invalid_path' });
    expect(isFolder).not.toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();
  });

  it.each([5, null, '', 'bad name', '..', ['Ubuntu']])('400 invalid_environment for the environment %j', async (environment) => {
    const { app, start, isFolder } = await setup({ wsl: true, folders: ['Ubuntu:/home/me/demo'] });
    const response = await post(app, { path: '/home/me/demo', environment });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: 'invalid_environment' });
    expect(isFolder).not.toHaveBeenCalled();
    expect(start).not.toHaveBeenCalled();
  });

  it('checks the environment before the name, and the name before the folder', async () => {
    const { app, isFolder } = await setup({ wsl: true, folders: [] });
    const badEnvironment = await post(app, { path: '/home/me/demo', environment: 'bad name', name: 5 });
    expect(badEnvironment.json()).toEqual({ error: 'invalid_environment' });
    const badName = await post(app, { path: '/home/me/missing', environment: 'Ubuntu', name: 5 });
    expect(badName.statusCode).toBe(400);
    expect(badName.json()).not.toEqual({ error: 'folder_not_found' });
    expect(isFolder).not.toHaveBeenCalled();
  });

  it('holds the trimmed name of a session started in a distribution', async () => {
    const { app, setName } = await setup({ wsl: true, folders: ['Ubuntu:/home/me/demo'] });
    const response = await post(app, { path: '/home/me/demo', environment: 'Ubuntu', name: '  Demo work  ' });
    expect(response.statusCode).toBe(201);
    expect(setName).toHaveBeenCalledWith('hosted-1', 'Demo work');
  });
});

describe('POST /api/sessions without WSL (Linux, macOS)', { timeout: 30_000 }, () => {
  it('ignores the environment and starts the local session in the folder', async () => {
    const folder = await tempDir('ai-client-start-wsl-');
    const { app, start, isFolder } = await setup({ wsl: false });
    const response = await post(app, { path: folder, environment: 'Ubuntu' });
    expect(response.statusCode).toBe(201);
    expect(isFolder).not.toHaveBeenCalled();
    expect(start.mock.calls[0]![2]).toBeUndefined();
  });

  it('ignores an invalid environment', async () => {
    const folder = await tempDir('ai-client-start-wsl-');
    const { app } = await setup({ wsl: false });
    expect((await post(app, { path: folder, environment: 'bad name' })).statusCode).toBe(201);
  });
});
