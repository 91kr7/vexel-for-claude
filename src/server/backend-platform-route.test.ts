import vm from 'node:vm';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { backendPlatformOf, registerBackendPlatformRoute } from './backend-platform-route.js';
import { registerLocalAccessGuard } from './local-access-guard.js';

// REQ tests at the REST API of plan-windows_native, batch windows-window: the backend platform signal.
const apps: FastifyInstance[] = [];
const PATH = '/api/backend-platform.js';

async function routeOn(platform: NodeJS.Platform, guarded = false): Promise<FastifyInstance> {
  const app = Fastify();
  if (guarded) registerLocalAccessGuard(app);
  registerBackendPlatformRoute(app, platform);
  await app.ready();
  apps.push(app);
  return app;
}

const get = (app: FastifyInstance, headers: Record<string, string> = {}) =>
  app.inject({ method: 'GET', url: PATH, headers: { host: '127.0.0.1:4001', ...headers } });

/** Runs the script as the page does, against a page root that records its attributes. */
function markOf(script: string): Map<string, string> {
  const attributes = new Map<string, string>();
  const documentElement = { setAttribute: (name: string, value: string) => void attributes.set(name, String(value)) };
  vm.runInNewContext(script, { document: { documentElement } });
  return attributes;
}

afterEach(async () => {
  for (const app of apps.splice(0)) await app.close();
});

describe('backendPlatformOf', () => {
  it('is "windows" only for win32', () => {
    expect(backendPlatformOf('win32')).toBe('windows');
  });

  // plan-windows_native/REQ-29: Linux (WSL included) and macOS are not Windows
  it.each(['linux', 'darwin', 'freebsd', 'openbsd', 'aix', 'sunos'] as const)('is "other" for %s', (platform) => {
    expect(backendPlatformOf(platform)).toBe('other');
  });
});

describe('GET /api/backend-platform.js', () => {
  // plan-windows_native/REQ-25
  it('on a Windows backend answers 200 with a script that marks the page root with data-backend-platform="windows"', async () => {
    const response = await get(await routeOn('win32'));
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toBe('text/javascript; charset=utf-8');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(Object.fromEntries(markOf(response.body))).toEqual({ 'data-backend-platform': 'windows' });
  });

  // plan-windows_native/REQ-29
  it.each(['linux', 'darwin'] as const)('on a %s backend the script marks the page root with data-backend-platform="other"', async (platform) => {
    const response = await get(await routeOn(platform));
    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toBe('text/javascript; charset=utf-8');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(Object.fromEntries(markOf(response.body))).toEqual({ 'data-backend-platform': 'other' });
  });

  it('follows the platform of the running process by default', async () => {
    const app = Fastify();
    registerBackendPlatformRoute(app);
    await app.ready();
    apps.push(app);
    const expected = process.platform === 'win32' ? 'windows' : 'other';
    expect(markOf((await get(app)).body).get('data-backend-platform')).toBe(expected);
  });

  // spec BackendPlatformRoute: every call of the same server start gives the same script
  it('gives the same script to every call', async () => {
    const app = await routeOn('win32');
    const answers = await Promise.all([get(app), get(app), get(app)]);
    expect(new Set(answers.map((response) => response.body)).size).toBe(1);
  });

  // spec BackendPlatformRoute: LocalAccessGuard applies; a <script> tag of the page sends no Origin
  it('behind LocalAccessGuard, a local request without Origin passes', async () => {
    const response = await get(await routeOn('win32', true));
    expect(response.statusCode).toBe(200);
    expect(markOf(response.body).get('data-backend-platform')).toBe('windows');
  });

  it('behind LocalAccessGuard, a request whose Host is not local gets 403', async () => {
    const response = await get(await routeOn('win32', true), { host: 'evil.example:4001' });
    expect(response.statusCode).toBe(403);
  });

  it('behind LocalAccessGuard, a request from another origin gets 403', async () => {
    const response = await get(await routeOn('win32', true), { origin: 'http://evil.example' });
    expect(response.statusCode).toBe(403);
  });
});
