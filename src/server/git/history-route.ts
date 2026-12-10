import type { FastifyInstance } from 'fastify';
import { answer, isInsideRepository } from './changes-route.js';
import { lookupCommitFileDiff } from './commit-diff-lookup.js';
import { lookupCommitFiles } from './commit-files-lookup.js';
import { type GitRouteOptions, gitTargetOf } from './git-environment.js';
import type { GitRunner } from './git-runner.js';
import { lookupHistory } from './history-lookup.js';

// Full object names only: SHA-1 or SHA-256.
const isFullHash = (hash: string | undefined): hash is string => hash !== undefined && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(hash);

const offsetOf = (offset: string | undefined): number | undefined => {
  if (offset === undefined) return 0;
  const value = Number(offset);
  return /^\d+$/.test(offset) && Number.isSafeInteger(value) ? value : undefined;
};

export function registerHistoryRoutes(app: FastifyInstance, runner: Pick<GitRunner, 'run' | 'runCapped'>, options: GitRouteOptions = {}): void {
  app.get<{ Querystring: { path?: string; environment?: string; offset?: string } }>('/api/git/history', async (request, reply) => {
    const target = gitTargetOf(runner, options, request.query.path, request.query.environment);
    if ('error' in target) return reply.code(400).send({ error: target.error });
    const offset = offsetOf(request.query.offset);
    if (offset === undefined) return reply.code(400).send({ error: 'invalid_offset' });
    return answer(reply, () => lookupHistory(target.runner, target.folder, offset));
  });

  app.get<{ Querystring: { path?: string; environment?: string; hash?: string } }>('/api/git/commit-files', async (request, reply) => {
    const { hash } = request.query;
    const target = gitTargetOf(runner, options, request.query.path, request.query.environment);
    if ('error' in target) return reply.code(400).send({ error: target.error });
    if (!isFullHash(hash)) return reply.code(400).send({ error: 'invalid_hash' });
    return answer(reply, async () => ({ files: await lookupCommitFiles(target.runner, target.folder, hash) }));
  });

  app.get<{ Querystring: { path?: string; environment?: string; hash?: string; file?: string; oldPath?: string } }>('/api/git/commit-diff', async (request, reply) => {
    const { hash, file, oldPath } = request.query;
    const target = gitTargetOf(runner, options, request.query.path, request.query.environment);
    if ('error' in target) return reply.code(400).send({ error: target.error });
    if (!isFullHash(hash)) return reply.code(400).send({ error: 'invalid_hash' });
    if (file === undefined || !isInsideRepository(file) || (oldPath !== undefined && !isInsideRepository(oldPath))) {
      return reply.code(400).send({ error: 'invalid_file' });
    }
    return answer(reply, () => lookupCommitFileDiff(target.runner, target.folder, oldPath === undefined ? { hash, file } : { hash, file, oldPath }));
  });
}
