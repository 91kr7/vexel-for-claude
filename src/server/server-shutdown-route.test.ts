import Fastify from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerServerShutdownRoute } from './server-shutdown-route.js';

// Unit tests of the ServerShutdownRoute spec, plan-windows_native/REQ-15.
const apps: ReturnType<typeof Fastify>[] = [];
afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
});

async function appWith(shutdown: () => void) {
  const app = Fastify();
  apps.push(app);
  registerServerShutdownRoute(app, shutdown);
  await app.ready();
  return app;
}

describe('plan-windows_native/REQ-15 POST /api/server/shutdown', () => {
  it('answers 202 { status: "stopping" } and runs the shutdown once', async () => {
    const shutdown = vi.fn();
    const app = await appWith(shutdown);
    const response = await app.inject({ method: 'POST', url: '/api/server/shutdown' });
    expect(response.statusCode).toBe(202);
    expect(response.json()).toEqual({ status: 'stopping' });
    await vi.waitFor(() => expect(shutdown).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(shutdown).toHaveBeenCalledTimes(1);
  });

  it('runs the shutdown only after the answer is sent', async () => {
    const order: string[] = [];
    const app = Fastify();
    apps.push(app);
    registerServerShutdownRoute(app, () => order.push('shutdown'));
    app.addHook('onSend', async (_request, _reply, payload) => {
      order.push('send');
      return payload;
    });
    await app.ready();
    await app.inject({ method: 'POST', url: '/api/server/shutdown' });
    await vi.waitFor(() => expect(order).toContain('shutdown'));
    expect(order).toEqual(['send', 'shutdown']);
  });

  it('a GET does not run the shutdown', async () => {
    const shutdown = vi.fn();
    const app = await appWith(shutdown);
    const response = await app.inject({ method: 'GET', url: '/api/server/shutdown' });
    expect(response.statusCode).toBeGreaterThanOrEqual(400);
    expect(shutdown).not.toHaveBeenCalled();
  });
});
