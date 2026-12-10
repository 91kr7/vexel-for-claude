import type { FastifyInstance } from 'fastify';
import { type GitRouteOptions, gitTargetOf } from './git-environment.js';
import { GitError, type GitRunner } from './git-runner.js';
import { detectRepositories } from './repository-detection.js';

export function registerRepositoryRoute(app: FastifyInstance, runner: Pick<GitRunner, 'run'>, options: GitRouteOptions = {}): void {
  app.get<{ Querystring: { path?: string; environment?: string } }>('/api/git/repository', async (request, reply) => {
    const target = gitTargetOf(runner, options, request.query.path, request.query.environment);
    if ('error' in target) return reply.code(400).send({ error: target.error });
    try {
      return await detectRepositories(target.runner, target.folder, target.folders);
    } catch (error) {
      if (error instanceof GitError) return reply.code(500).send({ error: 'git_error', message: error.message });
      throw error;
    }
  });
}
