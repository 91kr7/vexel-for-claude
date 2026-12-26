import type { FastifyInstance } from 'fastify';
import type { SessionRegistry } from './session-registry.js';
import type { SessionStateTracker } from './session-state-tracker.js';

export interface AnswerDependencies {
  registry: Pick<SessionRegistry, 'get'>;
  tracker: Pick<SessionStateTracker, 'offersAnswer' | 'applyUserInput'>;
}

export function registerAnswerRoute(app: FastifyInstance, { registry, tracker }: AnswerDependencies): void {
  app.post<{ Params: { id: string }; Body: unknown }>('/api/sessions/:id/answer', async (request, reply) => {
    const session = registry.get(request.params.id);
    if (!session) return reply.code(404).send({ error: 'session_not_found' });
    const { list, option } = (request.body ?? {}) as { list?: unknown; option?: unknown };
    if (!Number.isInteger(list) || !Number.isInteger(option)) return reply.code(400).send({ error: 'invalid_answer' });
    await session.outputRead();
    if (session.exited || !tracker.offersAnswer(session.id, list as number, option as number)) {
      return reply.code(409).send({ error: 'answer_not_offered' });
    }
    session.write(String(option));
    tracker.applyUserInput(session.id, String(option));
    return reply.code(204).send();
  });
}
