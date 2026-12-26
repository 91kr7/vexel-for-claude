import { setTimeout as wait } from 'node:timers/promises';
import type { FastifyInstance } from 'fastify';
import { type SendHold, sendHoldOf } from './send-hold.js';
import type { Session, SessionRegistry } from './session-registry.js';
import type { SessionStateTracker } from './session-state-tracker.js';

// An Enter that follows a paste too closely can become part of the pasted text.
const ENTER_DELAY_MS = 300;
const ENTER = '\r';

export interface MessageDependencies {
  registry: Pick<SessionRegistry, 'get'>;
  tracker: Pick<SessionStateTracker, 'get' | 'applyUserInput' | 'lookAtScreen'>;
}

const REFUSALS = { request: 'request_open', panel: 'panel_open' } as const satisfies Record<SendHold, string>;

type Refusal = (typeof REFUSALS)[SendHold];
type Outcome = { sent: true } | { sent: false; error: Refusal | 'session_ended'; pasted?: true };

// Shared by the routes of the local and of the remote listener.
const lastMessages = new WeakMap<Session, Promise<unknown>>();

/** No control character stays: an Esc in the text could end the paste. */
function cleanText(text: string): string {
  return text.replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '');
}

export function registerMessageRoute(app: FastifyInstance, { registry, tracker }: MessageDependencies): void {
  const refusalOf = async (session: Session): Promise<Refusal | undefined> => {
    await session.outputRead();
    const openRequest = tracker.get(session.id)?.openRequest;
    const hold = sendHoldOf({ openRequest, showsAnswerList: () => session.showsAnswerList() });
    if (hold === undefined) return undefined;
    tracker.lookAtScreen(session.id);
    return REFUSALS[hold];
  };

  const send = async (session: Session, text: string): Promise<Outcome> => {
    const refusal = await refusalOf(session);
    if (session.exited) return { sent: false, error: 'session_ended' };
    if (refusal) return { sent: false, error: refusal };
    session.paste(text);
    await wait(ENTER_DELAY_MS);
    const refusalAfterPaste = await refusalOf(session);
    if (session.exited) return { sent: false, error: 'session_ended' };
    if (refusalAfterPaste) return { sent: false, error: refusalAfterPaste, pasted: true };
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
