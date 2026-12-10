// DroppedPathRoute: plan-windows_native/REQ-76.
import Fastify from 'fastify';
import { describe, expect, it } from 'vitest';
import { registerDroppedPathRoute } from './dropped-path-route.js';

const sessions: Record<string, string | undefined> = { wsl: 'Ubuntu', win: undefined };

async function serve() {
  const app = Fastify();
  registerDroppedPathRoute(app, { distributionOf: (id) => (id in sessions ? sessions[id] : null) });
  await app.ready();
  return app;
}

const post = async (id: string, payload: unknown) => {
  const app = await serve();
  const response = await app.inject({ method: 'POST', url: `/api/sessions/${id}/dropped-paths`, payload: payload as object });
  await app.close();
  return response;
};

describe('POST /api/sessions/:id/dropped-paths', () => {
  it('gives the path the distribution sees for each Windows path, in the same order', async () => {
    const response = await post('wsl', { paths: ['C:\\Users\\me\\My Docs\\plan.md', 'D:\\data\\a.txt', '\\\\wsl.localhost\\Ubuntu\\home\\me\\x'] });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ paths: ['/mnt/c/Users/me/My Docs/plan.md', '/mnt/d/data/a.txt', '/home/me/x'] });
  });

  it('keeps a path with no distribution form as it is', async () => {
    const response = await post('wsl', { paths: ['\\\\server\\share\\a.txt', '\\\\wsl.localhost\\Debian\\home\\a'] });
    expect(response.json()).toEqual({ paths: ['\\\\server\\share\\a.txt', '\\\\wsl.localhost\\Debian\\home\\a'] });
  });

  it('answers 200 with no paths for an empty list', async () => {
    const response = await post('wsl', { paths: [] });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ paths: [] });
  });

  it.each([
    ['a missing list', {}],
    ['a string', { paths: 'C:\\a.txt' }],
    ['a list with a number', { paths: ['C:\\a.txt', 5] }],
    ['more than 1000 paths', { paths: Array.from({ length: 1001 }, () => 'C:\\a.txt') }],
  ])('answers 400 invalid_paths for %s', async (_name, payload) => {
    const response = await post('wsl', payload);
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ error: 'invalid_paths' });
  });

  it('accepts exactly 1000 paths', async () => {
    const response = await post('wsl', { paths: Array.from({ length: 1000 }, () => 'C:\\a.txt') });
    expect(response.statusCode).toBe(200);
    expect(response.json().paths).toHaveLength(1000);
  });

  it('answers 404 session_not_found for an unknown session', async () => {
    const response = await post('nope', { paths: ['C:\\a.txt'] });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: 'session_not_found' });
  });

  it('answers 409 not_wsl_session for a session that runs on Windows', async () => {
    const response = await post('win', { paths: ['C:\\a.txt'] });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({ error: 'not_wsl_session' });
  });
});
