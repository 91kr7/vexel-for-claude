import type { FastifyInstance } from 'fastify';
import type { Session, SessionRegistry } from './session-registry.js';
import type { SessionStateTracker } from './session-state-tracker.js';

const MAX_TERMINAL_SIZE = 1000;
// What xterm.js sends by itself: answers to the queries of the CLI, and focus reports. A viewer that sends only these is not in use.
const TERMINAL_REPORTS =
  /^(?:\x1b\[(?:[?>]?\d[\d;]*(?:[cnRt]|\$y)|[IO])|\x1b[P\]][^\x07\x1b]*(?:\x07|\x1b\\))+$/;

type ClientMessage =
  | { type: 'input'; data: string }
  | { type: 'resize'; cols: number; rows: number };

function parseClientMessage(raw: string): ClientMessage | undefined {
  let message: unknown;
  try {
    message = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (typeof message !== 'object' || message === null) return undefined;
  const candidate = message as Record<string, unknown>;
  if (candidate.type === 'input' && typeof candidate.data === 'string') {
    return { type: 'input', data: candidate.data };
  }
  if (candidate.type === 'resize' && isTerminalSize(candidate.cols) && isTerminalSize(candidate.rows)) {
    return { type: 'resize', cols: candidate.cols, rows: candidate.rows };
  }
  return undefined;
}

interface TerminalSize {
  cols: number;
  rows: number;
}

class ViewerSizes {
  readonly #session: Session;
  /** The viewer used last comes last. */
  readonly #sizes = new Map<object, TerminalSize>();

  constructor(session: Session) {
    this.#session = session;
  }

  resize(viewer: object, size: TerminalSize): void {
    this.#sizes.delete(viewer);
    this.#sizes.set(viewer, size);
    this.#session.resize(size.cols, size.rows);
  }

  use(viewer: object): void {
    const size = this.#sizes.get(viewer);
    if (size && this.#lastUsed() !== viewer) this.resize(viewer, size);
  }

  leave(viewer: object): void {
    const wasLast = this.#lastUsed() === viewer;
    this.#sizes.delete(viewer);
    const next = this.#sizes.get(this.#lastUsed() ?? viewer);
    if (wasLast && next) this.#session.resize(next.cols, next.rows);
  }

  #lastUsed(): object | undefined {
    return [...this.#sizes.keys()].at(-1);
  }
}

// Shared by the routes of the local and of the remote listener.
const sizesOfSessions = new WeakMap<Session, ViewerSizes>();

function viewerSizesOf(session: Session): ViewerSizes {
  const sizes = sizesOfSessions.get(session) ?? new ViewerSizes(session);
  sizesOfSessions.set(session, sizes);
  return sizes;
}

function isTerminalSize(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_TERMINAL_SIZE;
}

export function registerAttachSessionRoute(
  app: FastifyInstance,
  registry: SessionRegistry,
  tracker?: SessionStateTracker,
): void {
  app.get<{ Params: { id: string } }>('/api/sessions/:id/attach', { websocket: true }, (socket, request) => {
    const session = registry.get(request.params.id);
    if (!session) {
      socket.close(4404, 'session not found');
      return;
    }
    const sizes = viewerSizesOf(session);
    const detach = session.attach({
      send: (data) => socket.send(data),
      end: () => socket.close(1000, 'session ended'),
    });
    socket.on('message', (raw, isBinary) => {
      if (isBinary) return;
      const message = parseClientMessage(raw.toString());
      if (message?.type === 'input') {
        if (!TERMINAL_REPORTS.test(message.data)) sizes.use(socket);
        session.write(message.data);
        tracker?.applyUserInput(session.id, message.data);
      }
      if (message?.type === 'resize') sizes.resize(socket, { cols: message.cols, rows: message.rows });
    });
    socket.on('close', () => {
      detach();
      sizes.leave(socket);
    });
  });
}
