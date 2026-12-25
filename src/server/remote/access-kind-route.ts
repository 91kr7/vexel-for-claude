import type { FastifyInstance } from 'fastify';

export type AccessKind = 'local' | 'remote';

export function registerAccessKindRoute(app: FastifyInstance, kind: AccessKind): void {
  app.get('/api/access-kind', async () => ({ kind }));
}
