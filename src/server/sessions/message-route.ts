import { setTimeout as wait } from 'node:timers/promises';
import type { FastifyInstance } from 'fastify';
import type { Session, SessionRegistry } from './session-registry.js';
import type { SessionStateTracker } from './session-state-tracker.js';

// An Enter that follows a paste too closely can become part of the pasted text.
const ENTER_DELAY_MS = 300;
const ENTER = '\r';

export interface MessageDependencies {
  registry: Pick<SessionRegistry, 'get'>;
  tracker: Pick<SessionStateTracker, 'get' | 'applyUserInput'>;
}

type Hold = 'request_open' | 'panel_open';
type Outcome = { sent: true } | { sent: false; error: Hold | 'session_ended'; pasted?: true };

// Shared by the routes of the local and of the remote listener.
const lastMessages = new WeakMap<Session, Promise<unknown>>();

/** No control character stays: an Esc in the text could end the paste. */
function cleanText(text: string): string {
  return text.replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '');
}

export function registerMessageRoute(app: FastifyInstance, { registry, tracker }: MessageDependencies): void {
  const holdOf = async (session: Session): Promise<Hold | undefined> => {
    await session.outputRead();
    if (tracker.get(session.id)?.openRequest !== undefined) return 'request_open';
    return session.showsAnswerList() ? 'panel_open' : undefined;
  };

  const send = async (session: Session, text: string): Promise<Outcome> => {
    const hold = await holdOf(session);
    if (session.exited) return { sent: false, error: 'session_ended' };
    if (hold) return { sent: false, error: hold };
    session.paste(text);
    await wait(ENTER_DELAY_MS);
    const holdAfterPaste = await holdOf(session);
    if (session.exited) return { sent: false, error: 'session_ended' };
    if (holdAfterPaste) return { sent: false, error: holdAfterPaste, pasted: true };
    session.write(ENTER);
    tracker.applyUserInput(session.id, ENTER);
    return { sent: true };
  };

  app.post<{ Params: { id: string }; Body: unknown }>('/api/sessions/:id/message', async (request, reply) => {
    const session = registry.get(request.params.id);
    if (!session) return reply.code(404).send({ error: 'session_not_found' });
    const text = (request.body as { text?: unknown } | null | undefined)?.text;
    if (typeof text !== 'string') return reply.code(400).send({ error: 'invalid_message' });
    const message = cleanText(text);
    if (message.trim() === '') return reply.code(400).send({ error: 'empty_message' });
    const turn = (lastMessages.get(session) ?? Promise.resolve()).catch(() => undefined).then(() => send(session, message));
    lastMessages.set(session, turn);
    const { sent, ...refusal } = await turn;
    return sent ? reply.code(204).send() : reply.code(409).send(refusal);
  });
}
