import type { FastifyInstance } from 'fastify';
import { distributionPathOf } from './wsl-path.js';

export interface DroppedPathDependencies {
  /** The distribution of a hosted session, `undefined` for a session that runs on Windows; `null` when no hosted session has that id. */
  distributionOf: (sessionId: string) => string | undefined | null;
}

const MAX_PATHS = 1000;

export function registerDroppedPathRoute(app: FastifyInstance, deps: DroppedPathDependencies): void {
  app.post<{ Params: { id: string }; Body: unknown }>('/api/sessions/:id/dropped-paths', async (request, reply) => {
    const paths = (request.body as { paths?: unknown } | null)?.paths;
    if (!Array.isArray(paths) || paths.length > MAX_PATHS || !paths.every((path) => typeof path === 'string')) {
      return reply.code(400).send({ error: 'invalid_paths' });
    }
    const distribution = deps.distributionOf(request.params.id);
    if (distribution === null) return reply.code(404).send({ error: 'session_not_found' });
    if (distribution === undefined) return reply.code(409).send({ error: 'not_wsl_session' });
    return { paths: (paths as string[]).map((path) => distributionPathOf(path, distribution) ?? path) };
  });
}
