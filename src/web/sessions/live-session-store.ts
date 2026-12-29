import { useEffect, useState, useSyncExternalStore } from 'react';
import { onWake } from '../remote/wake-signal';
import { pageMessageDraftStore } from './message-draft-store';

export type SessionState = 'working' | 'needs_input' | 'idle' | 'ended';

export interface RunningTool {
  name: string;
  argument?: string;
  others: number;
}

export interface ContextOccupancy {
  used: number;
  window: number;
}

export interface TokenTotals {
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
}

export interface CostTotal {
  usd?: number;
  incomplete: boolean;
}

export interface SessionUsage {
  context?: ContextOccupancy;
  tokens?: TokenTotals;
  cost?: CostTotal;
}

export interface LatestText {
  text: string;
  subagentType?: string;
  at?: string;
}

export interface WaitingTool {
  subagentType?: string;
  name: string;
  argument?: string;
  others: number;
}

export type WaitingFor = 'response' | WaitingTool;

export interface LiveActivity {
  atWork: boolean;
  latestText?: LatestText;
  lastEventAt?: string;
  waitingFor?: WaitingFor;
}

/** What Claude waits for, on a hosted session: the answer to a permission request, or to a question. */
export interface OpenRequest {
  kind: 'permission' | 'question';
  /** Changes with each new list of answers on the screen. */
  list: number;
  /** Texts of the options of a permission, from number 1. Empty when none could be read. */
  options: string[];
}

export interface SessionSummary {
  id: string;
  folder: string;
  label: string;
  state: SessionState;
  lastActivity: string;
  external?: true;
  waitingTool?: string;
  /** What a hosted session waits for, as long as it needs input. Absent when not known. */
  requestKind?: 'permission' | 'question';
  /** On a hosted session that needs input. Changes with each new request, and only then. */
  requestMark?: number;
  openRequest?: OpenRequest;
  /** Claude Code shows a list or a panel. Absent also when the server does not say it. */
  openPanel?: true;
  /** Set by this page: a message was refused for a request or a panel, and nothing newer is known. */
  sendRefused?: true;
  resumable?: true;
  favorite?: true;
  runningTool?: RunningTool;
  usage?: SessionUsage;
  liveActivity?: LiveActivity;
}

export type LoadStatus = 'loading' | 'ready' | 'error';

const RETRY_DELAY_MS = 2000;

type SessionEvent = { type: 'session'; session: SessionSummary } | { type: 'session-removed'; id: string };

function isSessionEvent(value: unknown): value is SessionEvent {
  if (typeof value !== 'object' || value === null) return false;
  const { type, id } = value as { type?: unknown; id?: unknown };
  return type === 'session' || (type === 'session-removed' && typeof id === 'string');
}

export class LiveSessionStore {
  readonly #origin: string;
  readonly #listeners = new Set<() => void>();
  #sessions: readonly SessionSummary[] = [];
  #status: LoadStatus = 'loading';
  #stopCurrent: (() => void) | undefined;
  #stopWake: (() => void) | undefined;

  constructor(origin: string) {
    this.#origin = origin;
  }

  start(): void {
    this.stop();
    this.#setStatus('loading');
    this.#connect();
    this.#stopWake = onWake(() => {
      this.#stopCurrent?.();
      this.#connect();
    });
  }

  #connect(): void {
    const socket = new WebSocket(`${this.#origin.replace(/^http/, 'ws')}/api/sessions/events`);
    const listeners = new AbortController();
    let pending: SessionEvent[] | undefined = [];
    const fail = () => {
      if (listeners.signal.aborted) return;
      listeners.abort();
      socket.close();
      const retry = setTimeout(() => this.#connect(), RETRY_DELAY_MS);
      this.#stopCurrent = () => clearTimeout(retry);
      this.#setStatus('error');
    };

    socket.addEventListener(
      'message',
      (event: MessageEvent) => {
        let message: unknown;
        try {
          message = JSON.parse(String(event.data));
        } catch {
          return;
        }
        if (!isSessionEvent(message)) return;
        if (pending) pending.push(message);
        else this.#apply([message]);
      },
      { signal: listeners.signal },
    );
    socket.addEventListener(
      'open',
      () => {
        void fetch(`${this.#origin}/api/sessions`, { signal: listeners.signal })
          .then((response) => (response.ok ? (response.json() as Promise<SessionSummary[]>) : Promise.reject(new Error())))
          .then((sessions) => {
            if (listeners.signal.aborted) return;
            const events = pending ?? [];
            pending = undefined;
            this.#sessions = sessions;
            this.#status = 'ready';
            this.#apply(events);
          })
          .catch(fail);
      },
      { signal: listeners.signal },
    );
    socket.addEventListener('close', fail, { signal: listeners.signal });
    socket.addEventListener('error', fail, { signal: listeners.signal });

    this.#stopCurrent = () => {
      listeners.abort();
      socket.close();
    };
  }

  stop(): void {
    this.#stopWake?.();
    this.#stopWake = undefined;
    this.#stopCurrent?.();
    this.#stopCurrent = undefined;
  }

  /** The answer to a message: refused for a request or a panel, or sent. The next event of the session ends the mark. */
  markSend(sessionId: string, refused: boolean): void {
    const session = this.#sessions.find(({ id }) => id === sessionId);
    if (!session || (session.sendRefused === true) === refused) return;
    const { sendRefused: _previous, ...rest } = session;
    this.#apply([{ type: 'session', session: refused ? { ...rest, sendRefused: true } : rest }]);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  getSnapshot = (): readonly SessionSummary[] => this.#sessions;

  getStatus = (): LoadStatus => this.#status;

  #setStatus(status: LoadStatus): void {
    if (this.#status === status) return;
    this.#status = status;
    for (const listener of this.#listeners) listener();
  }

  #apply(events: SessionEvent[]): void {
    let next = [...this.#sessions];
    for (const event of events) {
      if (event.type === 'session-removed') {
        next = next.filter((session) => session.id !== event.id);
        continue;
      }
      const index = next.findIndex((session) => session.id === event.session.id);
      if (index === -1) next.push(event.session);
      else next[index] = event.session;
    }
    this.#sessions = next;
    for (const listener of this.#listeners) listener();
  }
}

export function useLiveSessions(): { sessions: readonly SessionSummary[]; status: LoadStatus } {
  const [store] = useState(() => new LiveSessionStore(window.location.origin));
  useEffect(() => {
    store.start();
    const stopMarks = pageMessageDraftStore().onSendAnswer((sessionId, refused) => store.markSend(sessionId, refused));
    return () => {
      stopMarks();
      store.stop();
    };
  }, [store]);
  const sessions = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const status = useSyncExternalStore(store.subscribe, store.getStatus);
  return { sessions, status };
}
