// EnvironmentListRoute: plan-windows_native/REQ-67, REQ-68.
import Fastify from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import { registerEnvironmentListRoute } from './environment-list-route.js';
import type { WslDistribution } from './wsl-distribution-list.js';

async function serve(list: () => Promise<WslDistribution[]>) {
  const app = Fastify();
  registerEnvironmentListRoute(app, { list });
  await app.ready();
  return app;
}

describe('GET /api/environments', () => {
  it('gives Windows first, then each distribution in the order of the list, stopped ones included, with running and default', async () => {
    const app = await serve(async () => [
      { name: 'Ubuntu', running: true, default: true },
      { name: 'Debian', running: false, default: false },
    ] as WslDistribution[]);
    const response = await app.inject({ method: 'GET', url: '/api/environments' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      { name: 'Windows', distribution: false },
      { name: 'Ubuntu', distribution: true, running: true, default: true },
      { name: 'Debian', distribution: true, running: false, default: false },
    ]);
    await app.close();
  });

  it('gives only Windows when the list fails', async () => {
    const app = await serve(async () => {
      throw new Error('wsl.exe missing');
    });
    const response = await app.inject({ method: 'GET', url: '/api/environments' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([{ name: 'Windows', distribution: false }]);
    await app.close();
  });

  it('reads a fresh list at each request', async () => {
    const list = vi
      .fn<() => Promise<WslDistribution[]>>()
      .mockResolvedValueOnce([{ name: 'Debian', running: false, default: true } as WslDistribution])
      .mockResolvedValueOnce([{ name: 'Debian', running: true, default: true } as WslDistribution]);
    const app = await serve(list);
    expect((await app.inject({ method: 'GET', url: '/api/environments' })).json()[1]).toMatchObject({ name: 'Debian', running: false });
    expect((await app.inject({ method: 'GET', url: '/api/environments' })).json()[1]).toMatchObject({ name: 'Debian', running: true });
    expect(list).toHaveBeenCalledTimes(2);
    await app.close();
  });
});
