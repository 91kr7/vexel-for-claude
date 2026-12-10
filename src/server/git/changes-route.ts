import { posix } from 'node:path';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { lookupChanges } from './changes-lookup.js';
import { lookupFileDiff } from './diff-lookup.js';
import { type GitRouteOptions, gitTargetOf } from './git-environment.js';
import { GitError, type GitRunner } from './git-runner.js';

export const isInsideRepository = (file: string) => {
  const normalized = posix.normalize(file);
  return file !== '' && !posix.isAbsolute(file) && normalized !== '..' && !normalized.startsWith('../') && !file.includes('\0');
};

export async function answer<T>(reply: FastifyReply, read: () => Promise<T>): Promise<T | FastifyReply> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof GitError) return reply.code(500).send({ error: 'git_error', message: error.message });
    throw error;
  }
}

export function registerChangesRoutes(app: FastifyInstance, runner: Pick<GitRunner, 'run' | 'runCapped'>, options: GitRouteOptions = {}): void {
  app.get<{ Querystring: { path?: string; environment?: string } }>('/api/git/changes', async (request, reply) => {
    const target = gitTargetOf(runner, options, request.query.path, request.query.environment);
    if ('error' in target) return reply.code(400).send({ error: target.error });
    return answer(reply, async () => ({ changes: await lookupChanges(target.runner, target.folder) }));
  });

  app.get<{ Querystring: { path?: string; environment?: string; group?: string; file?: string; oldPath?: string } }>('/api/git/diff', async (request, reply) => {
    const { group, file, oldPath } = request.query;
    const target = gitTargetOf(runner, options, request.query.path, request.query.environment);
    if ('error' in target) return reply.code(400).send({ error: target.error });
    if (group !== 'staged' && group !== 'unstaged') return reply.code(400).send({ error: 'invalid_group' });
    if (file === undefined || !isInsideRepository(file) || (oldPath !== undefined && !isInsideRepository(oldPath))) {
      return reply.code(400).send({ error: 'invalid_file' });
    }
    return answer(reply, () => lookupFileDiff(target.runner, target.folder, oldPath === undefined ? { group, file } : { group, file, oldPath }));
  });
}
