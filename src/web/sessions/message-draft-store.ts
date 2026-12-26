import { useSyncExternalStore } from 'react';

export interface MessageProblem {
  /** `held`: Claude waits for an answer, or shows a panel. `failed`: the message did not go out for another reason. */
  kind: 'held' | 'failed';
  text: string;
}

export interface MessageDraft {
  text: string;
  sending: boolean;
  problem?: MessageProblem;
}

/** `held`: the message was refused for an open request or an open panel. Otherwise it was sent. */
type SendAnswerListener = (sessionId: string, held: boolean) => void;

const EMPTY_DRAFT: MessageDraft = { text: '', sending: false };
const ANSWER_TIMEOUT_MS = 10_000;
const HELD = 'Claude is waiting for an answer. Answer first, then send your message.';
const PANEL = 'Claude Code shows a list or a panel. Answer or close it in the terminal, then send your message.';
const HELD_AFTER_PASTE = 'Claude asked for an answer before your message went out. Its text may already be in the terminal prompt.';
const NOT_REACHED = 'Cannot reach the PC. Your message is still here.';
const NO_ANSWER = 'The PC did not answer. Check the terminal before you send your message again.';
const NOT_SENT = 'Could not send the message.';
const REFUSALS: Record<string, string> = {
  session_not_found: 'The session no longer exists.',
  session_ended: 'The session has ended.',
};

async function requestMessage(sessionId: string, text: string): Promise<MessageProblem | undefined> {
  const signal = AbortSignal.timeout(ANSWER_TIMEOUT_MS);
  try {
    const response = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal,
    });
    if (response.ok) return undefined;
    const body = (await response.json().catch(() => null)) as { error?: string; pasted?: boolean } | null;
    if (body?.error === 'request_open' || body?.error === 'panel_open') {
      return { kind: 'held', text: body.pasted ? HELD_AFTER_PASTE : body.error === 'panel_open' ? PANEL : HELD };
    }
    return { kind: 'failed', text: REFUSALS[body?.error ?? ''] ?? NOT_SENT };
  } catch {
    return { kind: 'failed', text: signal.aborted ? NO_ANSWER : NOT_REACHED };
  }
}

/** One draft per session, for the life of the page: it outlives the view that shows it. */
export class MessageDraftStore {
  readonly #drafts = new Map<string, MessageDraft>();
  readonly #listeners = new Set<() => void>();
  readonly #answerListeners = new Set<SendAnswerListener>();

  get(sessionId: string): MessageDraft {
    return this.#drafts.get(sessionId) ?? EMPTY_DRAFT;
  }

  write(sessionId: string, text: string): void {
    if (!this.get(sessionId).sending) this.#set(sessionId, { text, sending: false });
  }

  /** Whether the message was sent. */
  async send(sessionId: string): Promise<boolean> {
    const { text, sending } = this.get(sessionId);
    if (sending || text.trim() === '') return false;
    this.#set(sessionId, { text, sending: true });
    const problem = await requestMessage(sessionId, text);
    this.#set(sessionId, problem ? { text, sending: false, problem } : undefined);
    if (problem?.kind !== 'failed') for (const listener of this.#answerListeners) listener(sessionId, problem !== undefined);
    return problem === undefined;
  }

  /** Claude waits for no answer any more, and shows no panel. */
  release(sessionId: string): void {
    const { problem, ...draft } = this.get(sessionId);
    if (problem?.kind === 'held') this.#set(sessionId, draft);
  }

  onSendAnswer(listener: SendAnswerListener): () => void {
    this.#answerListeners.add(listener);
    return () => this.#answerListeners.delete(listener);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  #set(sessionId: string, draft: MessageDraft | undefined): void {
    if (draft) this.#drafts.set(sessionId, draft);
    else this.#drafts.delete(sessionId);
    for (const listener of this.#listeners) listener();
  }
}

const pageStore = new MessageDraftStore();

export function pageMessageDraftStore(): MessageDraftStore {
  return pageStore;
}

export function useMessageDraft(sessionId: string, store: MessageDraftStore = pageStore): MessageDraft {
  const read = () => store.get(sessionId);
  return useSyncExternalStore(store.subscribe, read, read);
}
