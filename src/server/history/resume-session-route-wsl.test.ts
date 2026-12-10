// ResumeSessionRoute for a session of a distribution: plan-windows_native/REQ-69, REQ-73.
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Session } from '../sessions/session-registry.js';
import { tempDir } from '../test-support.js';
import { registerResumeSessionRoute, resumePastSession } from './resume-session-route.js';
import type { PastSession } from './session-history.js';

const apps: FastifyInstance[] = [];
afterEach(async () => {
  for (const app of apps.splice(0)) await app.close();
});

const ubuntuPast: PastSession = { id: 'wsl-terminal-1', folder: '/home/me/demo', firstUserMessage: 'Fix the bug', lastModified: new Date(), environment: 'Ubuntu' };

function deps(pastSession: PastSession | undefined, folders: string[], withWsl = true) {
  const start = vi.fn((_cwd: string, _resume?: unknown, _environment?: string) => ({ id: 'hosted-2' }) as unknown as Session);
  const isFolder = vi.fn(async (distribution: string, folder: string) => folders.includes(`${distribution}:${folder}`));
  return {
    start,
    isFolder,
    value: { history: { get: async () => pastSession }, registry: { start }, ...(withWsl ? { wsl: { isFolder } } : {}) },
  };
}

describe('resume of a session of a distribution', () => {
  it('starts it inside its distribution, in its Linux folder, resuming its Claude Code session id', async () => {
    const { start, isFolder, value } = deps(ubuntuPast, ['Ubuntu:/home/me/demo']);
    expect(await resumePastSession(value, 'wsl-terminal-1')).toEqual({ id: 'hosted-2' });
    expect(isFolder).toHaveBeenCalledWith('Ubuntu', '/home/me/demo');
    expect(start).toHaveBeenCalledWith('/home/me/demo', { sessionId: 'wsl-terminal-1', firstUserMessage: 'Fix the bug' }, 'Ubuntu');
  });

  it('gives folder_not_found when the folder is gone from the distribution, and starts nothing', async () => {
    const { start, value } = deps(ubuntuPast, []);
    expect(await resumePastSession(value, 'wsl-terminal-1')).toEqual({ error: 'folder_not_found' });
    expect(start).not.toHaveBeenCalled();
  });

  it('a local session still resumes on the local system, with no environment', async () => {
    const folder = await tempDir('ai-client-resume-wsl-');
    const local: PastSession = { id: 'local-1', folder, firstUserMessage: null, lastModified: new Date() };
    const { start, isFolder, value } = deps(local, []);
    expect(await resumePastSession(value, 'local-1')).toEqual({ id: 'hosted-2' });
    expect(isFolder).not.toHaveBeenCalled();
    expect(start.mock.calls[0]![0]).toBe(folder);
    expect(start.mock.calls[0]![2]).toBeUndefined();
  });

  it('POST /api/past-sessions/:id/resume answers 201 with the new id for a session of a distribution', async () => {
    const { start, value } = deps(ubuntuPast, ['Ubuntu:/home/me/demo']);
    const app = Fastify();
    registerResumeSessionRoute(app, value);
    await app.ready();
    apps.push(app);
    const response = await app.inject({ method: 'POST', url: '/api/past-sessions/wsl-terminal-1/resume' });
    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({ id: 'hosted-2' });
    expect(start.mock.calls[0]![2]).toBe('Ubuntu');
  });
});
