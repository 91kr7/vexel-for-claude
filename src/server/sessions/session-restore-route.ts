import type { FastifyInstance } from 'fastify';
import type { SessionRestore, SessionRestoreChoices } from './session-restore.js';

export interface SessionRestoreRouteDependencies {
  restore: Pick<SessionRestore, 'choices' | 'choose'>;
  /** `true` on a Windows backend, the only one with the `startDistributions` choice. */
  wsl: boolean;
}

type Body = Partial<Record<keyof SessionRestoreChoices, unknown>>;

const isChoice = (value: unknown): value is boolean | undefined => value === undefined || typeof value === 'boolean';

export function registerSessionRestoreRoute(app: FastifyInstance, { restore, wsl }: SessionRestoreRouteDependencies): void {
  const answer = () => {
    const { enabled, startDistributions } = restore.choices;
    return wsl ? { enabled, startDistributions } : { enabled };
  };
  app.get('/api/session-restore', async () => answer());
  app.put<{ Body: Body | null | undefined }>('/api/session-restore', async (request, reply) => {
    const { enabled, startDistributions } = request.body ?? {};
    const none = enabled === undefined && startDistributions === undefined;
    if (none || !isChoice(enabled) || !isChoice(startDistributions) || (startDistributions !== undefined && !wsl)) {
      return reply.code(400).send({ error: 'invalid_choice' });
    }
    await restore.choose({ ...(enabled !== undefined && { enabled }), ...(startDistributions !== undefined && { startDistributions }) });
    return answer();
  });
}
