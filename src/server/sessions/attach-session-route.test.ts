import { realpath } from 'node:fs/promises';
import fastifyWebsocket from '@fastify/websocket';
import Fastify, { type FastifyInstance } from 'fastify';
import xtermHeadless from '@xterm/headless';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FAKE_CLI, type WsClient, connectWs, delay, hex, tempDir, waitFor } from '../test-support.js';
import { registerAttachSessionRoute } from './attach-session-route.js';
import { type Session, SessionRegistry } from './session-registry.js';
import { SessionStateTracker } from './session-state-tracker.js';

let app: FastifyInstance;
let registry: SessionRegistry;
let baseUrl: string;
let workDir: string;
const started: Session[] = [];
const clients: WsClient[] = [];

beforeAll(async () => {
  // The real path: the CLI reports its folder as macOS resolves it (/var -> /private/var).
  workDir = await realpath(await tempDir());
  registry = new SessionRegistry({ command: FAKE_CLI });
  app = Fastify();
  await app.register(fastifyWebsocket);
  registerAttachSessionRoute(app, registry);
  await app.listen({ host: '127.0.0.1', port: 0 });
  const address = app.server.address();
  if (address === null || typeof address === 'string') throw new Error('no port');
  baseUrl = `ws://127.0.0.1:${address.port}`;
});

afterAll(async () => {
  for (const client of clients) client.socket.terminate();
  for (const session of started) session.write('/exit\r');
  await delay(200);
  await app.close();
});

function startSession(): Session {
  const session = registry.start(workDir);
  started.push(session);
  return session;
}

async function attach(session: Session): Promise<WsClient> {
  const client = connectWs(`${baseUrl}/api/sessions/${session.id}/attach`);
  clients.push(client);
  await waitFor(() => client.text().includes('READY'), 'fake CLI banner');
  return client;
}

const receivedInput = (client: WsClient) => [...client.text().matchAll(/IN:([0-9a-f]+)/g)].map((m) => m[1]).join('');

describe('GET /api/sessions/:id/attach', () => {
  it('closes with 4404 for an unknown session id', async () => {
    const client = connectWs(`${baseUrl}/api/sessions/unknown-id/attach`);
    clients.push(client);
    expect(await client.closed).toBe(4404);
  });

  it('sends the snapshot first, then the live output', async () => {
    const session = startSession();
    await attach(session);
    const late = await attach(session);
    expect(late.frames[0]).toContain('FAKE-CLI');
    expect(late.frames[0]).toContain(`CWD:${workDir}`);
    late.send({ type: 'input', data: 'live\r' });
    await waitFor(() => late.text().includes('LINE:live'), 'live output');
  });

  it('forwards input to the pty unchanged, Esc and control characters included', async () => {
    const client = await attach(startSession());
    const data = '/help\r\x1b\x03\x1b[A';
    client.send({ type: 'input', data });
    await waitFor(() => receivedInput(client).length >= hex(data).length, 'input echo');
    await delay(200);
    expect(receivedInput(client)).toBe(hex(data));
  });

  it('writes nothing to the pty except the client input', async () => {
    const client = await attach(startSession());
    client.send({ type: 'resize', cols: 100, rows: 40 });
    await waitFor(() => client.text().includes('WINCH:100x40'), 'resize');
    await delay(500);
    expect(receivedInput(client)).toBe('');
  });

  it('a valid resize resizes the pty', async () => {
    const client = await attach(startSession());
    client.send({ type: 'resize', cols: 1, rows: 1000 });
    await waitFor(() => client.text().includes('WINCH:1x1000'), 'resize');
  });

  it('ignores resize values that are not integers from 1 to 1000, and unknown frames', async () => {
    const client = await attach(startSession());
    const ignored: unknown[] = [
      { type: 'resize', cols: 0, rows: 30 },
      { type: 'resize', cols: 80, rows: 1001 },
      { type: 'resize', cols: 80.5, rows: 30 },
      { type: 'resize', cols: '80', rows: 30 },
      { type: 'resize', cols: 80 },
      { type: 'other', data: 'x' },
      'not json',
      { data: 'no type' },
    ];
    for (const frame of ignored) client.send(frame);
    client.send({ type: 'resize', cols: 77, rows: 22 });
    await waitFor(() => client.text().includes('WINCH:77x22'), 'valid resize after ignored frames');
    await delay(200);
    const winches = [...client.text().matchAll(/WINCH:(\d+x\d+)/g)].map((m) => m[1]);
    expect(winches).toEqual(['77x22']);
    expect(receivedInput(client)).toBe('');
    expect(client.closeCode).toBeUndefined();
  });

  it('closes with 1000 when the session process ends', async () => {
    const client = await attach(startSession());
    client.send({ type: 'input', data: '/exit\r' });
    expect(await client.closed).toBe(1000);
  });

  it('closing the socket never stops the session', async () => {
    const session = startSession();
    const first = await attach(session);
    first.socket.close();
    await first.closed;
    await delay(300);
    expect(session.exited).toBe(false);
    const second = await attach(session);
    second.send({ type: 'input', data: 'again\r' });
    await waitFor(() => second.text().includes('LINE:again'), 'session still answers');
  });
});

describe('GET /api/sessions/:id/attach with a state tracker', () => {
  let trackedApp: FastifyInstance;
  let tracker: SessionStateTracker;
  let trackedUrl: string;

  beforeAll(async () => {
    tracker = new SessionStateTracker();
    registry.onSessionStart((session) => tracker.track(session));
    trackedApp = Fastify();
    await trackedApp.register(fastifyWebsocket);
    registerAttachSessionRoute(trackedApp, registry, tracker);
    await trackedApp.listen({ host: '127.0.0.1', port: 0 });
    const address = trackedApp.server.address();
    if (address === null || typeof address === 'string') throw new Error('no port');
    trackedUrl = `ws://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await trackedApp.close();
  });

  async function attachTracked(session: Session): Promise<WsClient> {
    const client = connectWs(`${trackedUrl}/api/sessions/${session.id}/attach`);
    clients.push(client);
    await waitFor(() => client.text().includes('READY'), 'fake CLI banner');
    return client;
  }

  for (const [key, data] of [
    ['Esc', '\x1b'],
    ['Ctrl+C', '\x03'],
  ] as const) {
    // plan-claude_sessions_client/REQ-14: a lone interrupt key sets a working session idle and still reaches the pty
    it(`${key} alone sets a working session idle and reaches the pty unchanged`, async () => {
      const session = startSession();
      const client = await attachTracked(session);
      tracker.applyHookEvent(session.id, { hook_event_name: 'UserPromptSubmit', prompt: 'x' });
      expect(tracker.get(session.id)?.state).toBe('working');
      client.send({ type: 'input', data });
      await waitFor(() => receivedInput(client) === hex(data), 'input echo');
      expect(tracker.get(session.id)?.state).toBe('idle');
    });
  }

  // plan-claude_sessions_client/REQ-14, REQ-12: other input only sets last activity
  it('an arrow key keeps the state and updates last activity', async () => {
    const session = startSession();
    const client = await attachTracked(session);
    tracker.applyHookEvent(session.id, { hook_event_name: 'PermissionRequest' });
    const before = tracker.get(session.id)?.lastActivity ?? '';
    await delay(20);
    client.send({ type: 'input', data: '\x1b[A' });
    await waitFor(() => receivedInput(client) === hex('\x1b[A'), 'input echo');
    expect(tracker.get(session.id)?.state).toBe('needs_input');
    expect(Date.parse(tracker.get(session.id)?.lastActivity ?? '')).toBeGreaterThan(Date.parse(before));
  });
});

/** What the pty of the session gets, in order: `<cols>x<rows>` for a size, the hex of the text for an input. */
function recordPty(session: Session): string[] {
  const events: string[] = [];
  const resize = session.resize.bind(session);
  const write = session.write.bind(session);
  vi.spyOn(session, 'resize').mockImplementation((cols, rows) => {
    events.push(`${cols}x${rows}`);
    resize(cols, rows);
  });
  vi.spyOn(session, 'write').mockImplementation((data) => {
    events.push(hex(data));
    write(data);
  });
  return events;
}

/** The answers of a real terminal to the queries of a CLI. */
async function terminalAnswers(queries: string): Promise<string[]> {
  const terminal = new xtermHeadless.Terminal({ allowProposedApi: true });
  const answers: string[] = [];
  terminal.onData((data) => answers.push(data));
  await new Promise<void>((resolve) => terminal.write(queries, resolve));
  terminal.dispose();
  return answers;
}

const PC = { cols: 200, rows: 50 };
const PHONE = { cols: 45, rows: 40 };
const TABLET = { cols: 100, rows: 60 };

// plan-remote_access/REQ-34: decision "Terminal size"
describe('terminal size with several viewers', () => {
  async function viewer(session: Session, pty: string[], size?: { cols: number; rows: number }): Promise<WsClient> {
    const client = await attach(session);
    if (size) await act(client, pty, { type: 'resize', ...size }, [`${size.cols}x${size.rows}`]);
    return client;
  }

  /** Sends a message and expects exactly these events of the pty. */
  async function act(client: WsClient, pty: string[], message: object, events: string[]): Promise<void> {
    const before = pty.length;
    client.send(message);
    await waitFor(() => pty.length >= before + events.length, `the pty gets ${events.join(', ')}`);
    await delay(50);
    expect(pty.slice(before)).toEqual(events);
  }

  async function leave(client: WsClient, pty: string[], events: string[]): Promise<void> {
    const before = pty.length;
    client.socket.close();
    await client.closed;
    await delay(200);
    expect(pty.slice(before)).toEqual(events);
  }

  const input = (data: string) => ({ type: 'input', data });

  it('follows the viewer used last, and applies its size before its input', async () => {
    const session = startSession();
    const pty = recordPty(session);
    const pc = await viewer(session, pty, PC);
    const phone = await viewer(session, pty, PHONE);
    await act(phone, pty, input('a'), [hex('a')]);
    await act(pc, pty, input('b'), ['200x50', hex('b')]);
    await act(pc, pty, input('c'), [hex('c')]);
    await act(phone, pty, input('\x1b[A'), ['45x40', hex('\x1b[A')]);
    await waitFor(() => pc.text().includes('WINCH:45x40'), 'the CLI at the size of the phone');
  });

  it('goes back to the size of the viewer used before, each time the last one leaves', async () => {
    const session = startSession();
    const pty = recordPty(session);
    const pc = await viewer(session, pty, PC);
    const tablet = await viewer(session, pty, TABLET);
    const phone = await viewer(session, pty, PHONE);
    await act(pc, pty, input('x'), ['200x50', hex('x')]);
    await act(phone, pty, input('y'), ['45x40', hex('y')]);
    await leave(phone, pty, ['200x50']);
    await leave(pc, pty, ['100x60']);
    await leave(tablet, pty, []);
  });

  it('does not change when a viewer that is not the last one used leaves', async () => {
    const session = startSession();
    const pty = recordPty(session);
    const pc = await viewer(session, pty, PC);
    const phone = await viewer(session, pty, PHONE);
    await leave(pc, pty, []);
    await leave(phone, pty, []);
  });

  it('ignores the use and the leaving of a viewer that sent no size', async () => {
    const session = startSession();
    const pty = recordPty(session);
    const pc = await viewer(session, pty, PC);
    const silent = await viewer(session, pty);
    await act(silent, pty, input('q'), [hex('q')]);
    await act(pc, pty, input('r'), [hex('r')]);
    await leave(silent, pty, []);
    await leave(pc, pty, []);
  });

  it('does not count the automatic answers of a terminal as use, and still gives them to the CLI', async () => {
    const answers = await terminalAnswers('\x1b[c\x1b[>c\x1b[5n\x1b[6n\x1b[?6n\x1b[?2026$p\x1b[4$p\x1bP$qm\x1b\\');
    expect(answers.length).toBeGreaterThanOrEqual(7);
    const reports = [...answers, answers.slice(0, 3).join(''), '\x1b[I', '\x1b[O', '\x1b]11;rgb:1c1c/1c1c/1c1c\x1b\\', '\x1b]10;rgb:ffff/ffff/ffff\x07'];
    const session = startSession();
    const pty = recordPty(session);
    const pc = await viewer(session, pty, PC);
    await viewer(session, pty, PHONE);
    for (const report of reports) await act(pc, pty, input(report), [hex(report)]);
    await act(pc, pty, input(`${reports[0]}k`), ['200x50', hex(`${reports[0]}k`)]);
  });

  it.each([
    ['Esc', '\x1b'],
    ['Ctrl+C', '\x03'],
    ['Enter', '\r'],
    ['Page Up', '\x1b[5~'],
    ['F5', '\x1b[15~'],
    ['Shift+Tab', '\x1b[Z'],
    ['a paste', '\x1b[200~text\x1b[201~'],
  ])('counts %s as use', async (_name, data) => {
    const session = startSession();
    const pty = recordPty(session);
    const pc = await viewer(session, pty, PC);
    await viewer(session, pty, PHONE);
    await act(pc, pty, input(data), ['200x50', hex(data)]);
  });

  it('is one for the viewers of the local and of the remote listener', async () => {
    const remoteApp = Fastify();
    await remoteApp.register(fastifyWebsocket);
    registerAttachSessionRoute(remoteApp, registry);
    await remoteApp.listen({ host: '127.0.0.1', port: 0 });
    try {
      const session = startSession();
      const pty = recordPty(session);
      const pc = await viewer(session, pty, PC);
      const phone = connectWs(`ws://127.0.0.1:${(remoteApp.server.address() as { port: number }).port}/api/sessions/${session.id}/attach`);
      clients.push(phone);
      await waitFor(() => phone.text().includes('READY'), 'fake CLI banner');
      await act(phone, pty, { type: 'resize', ...PHONE }, ['45x40']);
      await act(pc, pty, input('a'), ['200x50', hex('a')]);
      await act(phone, pty, input('b'), ['45x40', hex('b')]);
      await leave(phone, pty, ['200x50']);
    } finally {
      await remoteApp.close();
    }
  });
});
