import type { FastifyInstance } from 'fastify';
import { type ProjectMarkStore, requestedMarkKey } from './project-mark-store.js';

export function registerProjectRemoveRoute(app: FastifyInstance, marks: Pick<ProjectMarkStore, 'remove'>): void {
  app.post<{ Body: unknown }>('/api/projects/remove', async (request, reply) => {
    const { folder, environment } = (request.body ?? {}) as { folder?: unknown; environment?: unknown };
    const key = await requestedMarkKey(folder, environment);
    if (key === undefined) {
      return reply.code(400).send({ error: 'invalid_path' });
    }
    await marks.remove(key);
    return reply.code(204).send();
  });
}
