import type { FastifyInstance } from 'fastify';
import { type ProjectMarkStore, requestedMarkKey } from './project-mark-store.js';

export function registerProjectFavoriteRoute(app: FastifyInstance, marks: Pick<ProjectMarkStore, 'setFavorite'>): void {
  app.put<{ Body: unknown }>('/api/projects/favorite', async (request, reply) => {
    const { folder, favorite, environment } = (request.body ?? {}) as { folder?: unknown; favorite?: unknown; environment?: unknown };
    const key = await requestedMarkKey(folder, environment);
    if (key === undefined) {
      return reply.code(400).send({ error: 'invalid_path' });
    }
    if (typeof favorite !== 'boolean') {
      return reply.code(400).send({ error: 'invalid_favorite' });
    }
    await marks.setFavorite(key, favorite);
    return reply.code(204).send();
  });
}
