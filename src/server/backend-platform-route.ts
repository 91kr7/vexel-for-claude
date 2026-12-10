import type { FastifyInstance } from 'fastify';

export const BACKEND_PLATFORM_PATH = '/api/backend-platform.js';

export type BackendPlatform = 'windows' | 'other';

export function backendPlatformOf(platform: NodeJS.Platform): BackendPlatform {
  return platform === 'win32' ? 'windows' : 'other';
}

// A classic script the page loads before its first paint: it marks the backend platform on the page root.
export function registerBackendPlatformRoute(app: FastifyInstance, platform: NodeJS.Platform = process.platform): void {
  const body = `document.documentElement.setAttribute('data-backend-platform', '${backendPlatformOf(platform)}');\n`;
  app.get(BACKEND_PLATFORM_PATH, async (_request, reply) =>
    reply.header('cache-control', 'no-store').type('text/javascript; charset=utf-8').send(body),
  );
}
