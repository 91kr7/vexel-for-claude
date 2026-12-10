// PastSessionListRoute with environments: plan-windows_native/REQ-71, REQ-74, REQ-77.
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tempDir } from '../test-support.js';
import type { WslDistribution } from '../wsl/wsl-distribution-list.js';
import { type PastSessionGroup, registerPastSessionListRoute } from './past-session-list-route.js';
import type { PastSession } from './session-history.js';

const apps: FastifyInstance[] = [];
afterEach(async () => {
  for (const app of apps.splice(0)) await app.close();
});

const past = (id: string, folder: string, minutesAgo: number, environment?: string): PastSession => ({
  id,
  folder,
  firstUserMessage: `message ${id}`,
  lastModified: new Date(Date.UTC(2026, 11, 9, 12, 0) - minutesAgo * 60_000),
  ...(environment ? { environment } : {}),
});

interface Options {
  local?: PastSession[];
  distributions?: WslDistribution[] | (() => Promise<WslDistribution[]>);
  histories?: Record<string, PastSession[] | Error>;
  folders?: string[];
  wsl?: boolean;
  environment?: string;
}

async function serve(options: Options) {
  const listDistribution = vi.fn(async (name: string) => {
    const history = options.histories?.[name];
    if (history instanceof Error) throw history;
    return history ?? [];
  });
  const distributions = vi.fn(
    typeof options.distributions === 'function' ? options.distributions : async () => (options.distributions as WslDistribution[] | undefined) ?? [],
  );
  const isFolder = vi.fn(async (distribution: string, folder: string) => (options.folders ?? []).includes(`${distribution}:${folder}`));
  const app = Fastify();
  registerPastSessionListRoute(app, {
    history: { list: async () => options.local ?? [], listDistribution },
    externalCheck: { runningSessionIds: async () => new Set<string>() },
    registry: { list: () => [] },
    tracker: { liveClaudeSessionIds: () => new Set<string>() },
    ...(options.environment !== undefined ? { environment: options.environment } : {}),
    ...(options.wsl === false ? {} : { wsl: { distributions, isFolder } }),
  });
  await app.ready();
  apps.push(app);
  return { app, listDistribution, distributions, isFolder };
}

const get = async (app: FastifyInstance, query = '') => {
  const response = await app.inject({ method: 'GET', url: `/api/past-sessions${query}` });
  return { status: response.statusCode, body: response.json() as PastSessionGroup[] & { error?: string } };
};

const running = (name: string, isDefault = false) => ({ name, running: true, default: isDefault }) as WslDistribution;
const stopped = (name: string) => ({ name, running: false, default: false }) as WslDistribution;

describe('GET /api/past-sessions on a Windows backend', { timeout: 30_000 }, () => {
  it('gives the local groups as "Windows" and the history of each running distribution as its own environment', async () => {
    const localFolder = await tempDir('ai-client-past-wsl-');
    const { app, listDistribution } = await serve({
      environment: 'Windows',
      local: [past('w1', localFolder, 1)],
      distributions: [running('Ubuntu', true)],
      histories: { Ubuntu: [past('u1', '/home/me/demo', 2, 'Ubuntu')] },
      folders: ['Ubuntu:/home/me/demo'],
    });
    const { status, body } = await get(app);
    expect(status).toBe(200);
    expect(body).toEqual([
      expect.objectContaining({ folder: localFolder, environment: 'Windows', available: true, sessions: [expect.objectContaining({ id: 'w1' })] }),
      expect.objectContaining({ folder: '/home/me/demo', environment: 'Ubuntu', available: true, sessions: [expect.objectContaining({ id: 'u1' })] }),
    ]);
    expect(listDistribution).toHaveBeenCalledWith('Ubuntu');
  });

  it('gives each stopped distribution as one empty stopped group after the others, in list order, and never reads its history', async () => {
    const { app, listDistribution } = await serve({
      environment: 'Windows',
      distributions: [stopped('Debian'), running('Ubuntu'), stopped('Alpine')],
      histories: { Ubuntu: [past('u1', '/home/me/demo', 2, 'Ubuntu')] },
    });
    const { body } = await get(app);
    expect(body.map((group) => [group.environment, group.folder])).toEqual([
      ['Ubuntu', '/home/me/demo'],
      ['Debian', ''],
      ['Alpine', ''],
    ]);
    expect(body[1]).toEqual({ folder: '', available: false, sessions: [], environment: 'Debian', stopped: true });
    expect(body[2]).toEqual({ folder: '', available: false, sessions: [], environment: 'Alpine', stopped: true });
    expect(listDistribution.mock.calls.map((call) => call[0])).toEqual(['Ubuntu']);
  });

  it('the same path in two distributions gives two groups', async () => {
    const { app } = await serve({
      environment: 'Windows',
      distributions: [running('Ubuntu'), running('Debian')],
      histories: { Ubuntu: [past('u1', '/home/me/demo', 1, 'Ubuntu')], Debian: [past('d1', '/home/me/demo', 2, 'Debian')] },
      folders: ['Ubuntu:/home/me/demo', 'Debian:/home/me/demo'],
    });
    const { body } = await get(app);
    expect(body.map((group) => [group.environment, group.folder, group.sessions.map((s) => s.id)])).toEqual([
      ['Ubuntu', '/home/me/demo', ['u1']],
      ['Debian', '/home/me/demo', ['d1']],
    ]);
  });

  it('orders groups by their most recent session across environments', async () => {
    const { app } = await serve({
      environment: 'Windows',
      distributions: [running('Ubuntu')],
      histories: { Ubuntu: [past('old', '/srv/a', 30, 'Ubuntu'), past('new', '/srv/b', 1, 'Ubuntu')] },
      local: [past('mid', 'C:\\work\\x', 10)],
    });
    const { body } = await get(app);
    expect(body.map((group) => group.sessions[0]!.id)).toEqual(['new', 'mid', 'old']);
  });

  it('a distribution group is available only when the folder is a folder of that distribution', async () => {
    const { app, isFolder } = await serve({
      environment: 'Windows',
      distributions: [running('Ubuntu')],
      histories: { Ubuntu: [past('u1', '/home/me/here', 1, 'Ubuntu'), past('u2', '/home/me/gone', 2, 'Ubuntu')] },
      folders: ['Ubuntu:/home/me/here'],
    });
    const { body } = await get(app);
    expect(body.map((group) => [group.folder, group.available])).toEqual([
      ['/home/me/here', true],
      ['/home/me/gone', false],
    ]);
    expect(isFolder).toHaveBeenCalledWith('Ubuntu', '/home/me/gone');
  });

  it('a distribution whose list fails gives no group, and the others still show', async () => {
    const { app } = await serve({
      environment: 'Windows',
      distributions: [running('Broken'), running('Ubuntu')],
      histories: { Broken: new Error('read failed'), Ubuntu: [past('u1', '/home/me/demo', 1, 'Ubuntu')] },
    });
    const { status, body } = await get(app);
    expect(status).toBe(200);
    expect(body.map((group) => group.environment)).toEqual(['Ubuntu']);
  });

  it('?environment=<distribution> gives only that distribution, read even when it is stopped', async () => {
    const { app, listDistribution } = await serve({
      environment: 'Windows',
      local: [past('w1', 'C:\\work\\x', 1)],
      distributions: [stopped('Debian'), running('Ubuntu')],
      histories: { Debian: [past('d1', '/home/me/demo', 3, 'Debian')], Ubuntu: [past('u1', '/srv', 2, 'Ubuntu')] },
      folders: ['Debian:/home/me/demo'],
    });
    const { status, body } = await get(app, '?environment=Debian');
    expect(status).toBe(200);
    expect(body).toEqual([expect.objectContaining({ folder: '/home/me/demo', environment: 'Debian', available: true, sessions: [expect.objectContaining({ id: 'd1' })] })]);
    expect(body[0]!.stopped).toBeUndefined();
    expect(listDistribution.mock.calls.map((call) => call[0])).toEqual(['Debian']);
  });

  it('?environment=Windows gives only the local groups', async () => {
    const { app, listDistribution } = await serve({
      environment: 'Windows',
      local: [past('w1', 'C:\\work\\x', 1)],
      distributions: [running('Ubuntu'), stopped('Debian')],
      histories: { Ubuntu: [past('u1', '/srv', 2, 'Ubuntu')] },
    });
    const { body } = await get(app, '?environment=Windows');
    expect(body.map((group) => [group.environment, group.sessions[0]!.id])).toEqual([['Windows', 'w1']]);
    expect(listDistribution).not.toHaveBeenCalled();
  });

  it.each(['bad%20name', '..', ''])('?environment=%s answers 400 invalid_environment', async (name) => {
    const { app } = await serve({ environment: 'Windows', distributions: [running('Ubuntu')] });
    const { status, body } = await get(app, `?environment=${name}`);
    expect(status).toBe(400);
    expect(body).toEqual({ error: 'invalid_environment' });
  });

  it('a failing distribution list still gives the local groups', async () => {
    const { app } = await serve({
      environment: 'Windows',
      local: [past('w1', 'C:\\work\\x', 1)],
      distributions: async () => {
        throw new Error('wsl.exe missing');
      },
    });
    const { status, body } = await get(app);
    expect(status).toBe(200);
    expect(body.map((group) => group.environment)).toEqual(['Windows']);
  });
});

describe('GET /api/past-sessions on Linux and macOS', { timeout: 30_000 }, () => {
  it('has no environment and no stopped group', async () => {
    const folder = await tempDir('ai-client-past-wsl-');
    const { app } = await serve({ wsl: false, local: [past('l1', folder, 1)] });
    const { body } = await get(app);
    expect(body).toHaveLength(1);
    expect(body[0]).not.toHaveProperty('environment');
    expect(body[0]).not.toHaveProperty('stopped');
  });

  it('answers 400 invalid_environment to any environment query', async () => {
    const { app } = await serve({ wsl: false });
    const { status, body } = await get(app, '?environment=Ubuntu');
    expect(status).toBe(400);
    expect(body).toEqual({ error: 'invalid_environment' });
  });
});
