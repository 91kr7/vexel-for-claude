// REQ tests of plan-unified_ui, batch phone-writing: MessageRoute and AnswerRoute on real sessions of the simulated CLI.
// The sessions have no hook settings: a test sends the hook event itself, so it chooses when the event arrives.
import { rm } from 'node:fs/promises';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FAKE_CLI, RecordingViewer, hex, tempDir, waitFor } from '../test-support.js';
import { registerAnswerRoute } from './answer-route.js';
import { registerMessageRoute } from './message-route.js';
import { type Session, SessionRegistry } from './session-registry.js';
import { SessionStateTracker } from './session-state-tracker.js';

const TIMEOUT_MS = 20_000;
const PASTE = { start: '\x1b[200~', end: '\x1b[201~' };

let app: FastifyInstance;
let workDir: string;
let registry: SessionRegistry;
let tracker: SessionStateTracker;
const started: Session[] = [];

beforeAll(async () => {
  workDir = await tempDir();
  registry = new SessionRegistry({ command: FAKE_CLI });
  tracker = new SessionStateTracker();
  app = Fastify();
  registerMessageRoute(app, { registry, tracker });
  registerAnswerRoute(app, { registry, tracker });
  await app.ready();
});

afterAll(async () => {
  for (const session of started) session.stop();
  await waitFor(() => started.every((session) => session.exited), 'sessions exit', TIMEOUT_MS);
  await app.close();
  await rm(workDir, { recursive: true, force: true });
});

interface Open {
  session: Session;
  sees: (text: string) => Promise<void>;
  /** Everything the CLI got after its first commands, as one text. */
  received: () => string;
  output: () => string;
}

/** A session that has run the given lines, each one until its text shows. */
async function start(...commands: [line: string, until: string][]): Promise<Open> {
  const session = registry.start(workDir);
  started.push(session);
  tracker.track(session);
  const viewer = new RecordingViewer();
  session.attach(viewer);
  const sees = (text: string) => waitFor(() => viewer.text.includes(text), text, TIMEOUT_MS);
  await sees('READY');
  for (const [line, until] of commands) {
    session.write(`${line}\r`);
    await sees(until);
  }
  const from = viewer.text.length;
  const output = () => viewer.text.slice(from);
  const received = () => Buffer.from([...output().matchAll(/IN:([0-9a-f]+)/g)].map((match) => match[1]).join(''), 'hex').toString();
  return { session, sees, received, output };
}

const post = (id: string, route: 'message' | 'answer', payload: object) => app.inject({ method: 'POST', url: `/api/sessions/${id}/${route}`, payload });
const message = async (id: string, text: string) => {
  const { statusCode, body } = await post(id, 'message', { text });
  return { status: statusCode, body: body === '' ? undefined : (JSON.parse(body) as unknown) };
};
const answer = async (id: string, list: unknown, option: unknown) => (await post(id, 'answer', { list, option })).statusCode;

const permissionOpens = (id: string) => tracker.applyHookEvent(id, { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
const request = (id: string) => tracker.get(id)?.openRequest;
/** Answers the list by hand. An Enter that went out before would have taken the first option already. */
async function onlyAnswerIs(open: Open, option: number): Promise<void> {
  open.session.write(String(option));
  await open.sees('ANSWERED:');
  expect([...open.output().matchAll(/ANSWERED:(\w+)/g)].map((match) => match[1])).toEqual([String(option)]);
}

const LIST_ON_SCREEN = 'esc to cancel';

describe('POST /api/sessions/:id/message', { timeout: 60_000 }, () => {
  // plan-unified_ui/REQ-69: slash commands included
  it.each(['hello Claude', '/help', '1 file is missing'])('sends "%s" as one line, then Enter', async (text) => {
    const { session, sees, received } = await start();
    expect(await message(session.id, text)).toEqual({ status: 204, body: undefined });
    await sees(`LINE:${text}`);
    expect(received()).toBe(`${text}\r`);
  });

  // plan-unified_ui/REQ-69: several lines are one message, and no text can end its own paste
  it('sends one paste, with its lines and without its control characters', async () => {
    const { session, received } = await start(['PASTE', 'PASTE-ON']);
    expect((await message(session.id, `one\ntwo\r\nthree\tfour${PASTE.end}\r\x03\x07five\x9b`)).status).toBe(204);
    await waitFor(() => received().endsWith(`${PASTE.end}\r`), 'the paste and Enter', TIMEOUT_MS);
    expect(received()).toBe(`${PASTE.start}one\rtwo\rthree\tfour[201~\rfive${PASTE.end}\r`);
  });

  // plan-unified_ui/REQ-69: a message is user input for the tracker
  it('counts as user input', async () => {
    const { session } = await start();
    const causes: string[] = [];
    const stop = tracker.onChange((summary, cause) => summary.id === session.id && causes.push(cause.type));
    await message(session.id, 'hello');
    stop();
    expect(causes).toContain('input');
  });

  // plan-unified_ui/REQ-69
  it('sends two messages at once one after the other', async () => {
    const { session, sees, received } = await start(['PASTE', 'PASTE-ON']);
    const answers = await Promise.all([message(session.id, 'first'), message(session.id, 'second')]);
    expect(answers.map(({ status }) => status)).toEqual([204, 204]);
    await sees('second');
    await waitFor(() => received().split('\r').length === 3, 'both Enters', TIMEOUT_MS);
    expect(received()).toBe(['first', 'second'].map((text) => `${PASTE.start}${text}${PASTE.end}\r`).join(''));
  });

  // plan-unified_ui/REQ-70: an Enter alone would send what the prompt already holds
  it.each(['', '  \n\t ', '\x1b\x03'])('refuses the empty text %j, and sends nothing', async (text) => {
    const { session, sees, received } = await start();
    expect(await message(session.id, text)).toEqual({ status: 400, body: { error: 'empty_message' } });
    session.write('end\r');
    await sees('LINE:end');
    expect(received()).toBe('end\r');
  });

  // message-route, contract
  it.each([{}, { text: 5 }, { text: null }, { text: ['1'] }])('refuses the body %j', async (body) => {
    const { session } = await start();
    const refused = await post(session.id, 'message', body);
    expect([refused.statusCode, refused.json()]).toEqual([400, { error: 'invalid_message' }]);
  });

  // plan-unified_ui/REQ-71
  it('sends nothing while a request is open, and sends again after the answer', async () => {
    const open = await start(['ALLOW 3', LIST_ON_SCREEN]);
    const { id } = open.session;
    permissionOpens(id);
    expect(await message(id, '1 file is missing')).toEqual({ status: 409, body: { error: 'request_open' } });
    await onlyAnswerIs(open, 3);
    tracker.applyUserInput(id, '3');
    await waitFor(() => request(id) === undefined, 'the request closes', TIMEOUT_MS);
    expect(tracker.get(id)?.state, 'plan-unified_ui/REQ-72: the refusal leaves the state').toBe('needs_input');
    expect((await message(id, 'do this instead')).status).toBe(204);
    await open.sees('LINE:do this instead');
  });

  // plan-unified_ui/REQ-71: the list shows before its hook event
  it('sends nothing while a list is on the screen with no event yet', async () => {
    const open = await start(['ALLOW 2', LIST_ON_SCREEN]);
    expect(await message(open.session.id, '1 file is missing')).toEqual({ status: 409, body: { error: 'panel_open' } });
    await onlyAnswerIs(open, 2);
  });

  // plan-unified_ui/REQ-71
  it('sends nothing to a panel, and sends again once it is closed', async () => {
    const { session, sees, received } = await start(['PANEL', 'esc to close']);
    expect(await message(session.id, 'hello')).toEqual({ status: 409, body: { error: 'panel_open' } });
    session.write('\x1b');
    await sees('PANEL-CLOSED');
    expect((await message(session.id, 'hello')).status).toBe(204);
    await sees('LINE:hello');
    expect(received()).toBe('hello\r');
  });

  // plan-unified_ui/REQ-75, decision "A late server"
  it('tells the tracker about a panel that it does not know, after the refusal', async () => {
    const session = registry.start(workDir);
    started.push(session);
    // No screen change reaches the tracker.
    tracker.track({ id: session.id, cwd: workDir, onExit: () => undefined, showsAnswerList: () => session.showsAnswerList() });
    const viewer = new RecordingViewer();
    session.attach(viewer);
    await waitFor(() => viewer.text.includes('READY'), 'READY', TIMEOUT_MS);
    session.write('PANEL\r');
    await waitFor(() => session.showsAnswerList(), 'the panel', TIMEOUT_MS);
    expect(tracker.get(session.id)?.openPanel).toBeUndefined();
    expect((await message(session.id, 'hello')).status).toBe(409);
    expect(tracker.get(session.id)?.openPanel).toBe(true);
  });

  // plan-unified_ui/REQ-71: the request opens after the paste, and Enter would take "Yes"
  it('sends no Enter when a list opens after the paste', async () => {
    const open = await start(['TRAP', 'TRAP-ON']);
    expect(await message(open.session.id, 'go on')).toEqual({ status: 409, body: { error: 'panel_open', pasted: true } });
    await onlyAnswerIs(open, 3);
  });

  // plan-unified_ui/REQ-71: the same, known only from the hook event
  it('sends no Enter when the event of a request arrives after the paste', async () => {
    const { session, sees, received } = await start(['PASTE', 'PASTE-ON']);
    const answered = message(session.id, 'go on');
    await waitFor(() => received().includes(PASTE.end), 'the paste', TIMEOUT_MS);
    permissionOpens(session.id);
    expect(await answered).toEqual({ status: 409, body: { error: 'request_open', pasted: true } });
    session.write('!');
    await sees(`IN:${hex('!')}`);
    expect(received()).toBe(`${PASTE.start}go on${PASTE.end}!`);
  });

  // plan-unified_ui/REQ-73
  it('says that a session has ended, or is not known', async () => {
    const { session } = await start();
    session.stop();
    await waitFor(() => session.exited, 'exit', TIMEOUT_MS);
    expect(await message(session.id, 'hello')).toEqual({ status: 409, body: { error: 'session_ended' } });
    expect(await message('no-such-session', 'hello')).toEqual({ status: 404, body: { error: 'session_not_found' } });
  });
});

describe('POST /api/sessions/:id/answer', { timeout: 60_000 }, () => {
  // plan-unified_ui/REQ-68
  it('sends the digit of an option of the list, once', async () => {
    const open = await start(['ALLOW 4', LIST_ON_SCREEN]);
    const { id } = open.session;
    permissionOpens(id);
    const { list, options } = request(id)!;
    expect(options).toHaveLength(4);
    for (const option of [0, 5, 9, -1]) expect(await answer(id, list, option), `option ${option}`).toBe(409);
    expect(await answer(id, list - 1, 1), 'an old list').toBe(409);
    expect(await answer(id, list + 1, 1), 'an unknown list').toBe(409);
    expect(open.received()).toBe('');

    expect(await answer(id, list, 4)).toBe(204);
    await open.sees('ANSWERED:4');
    const again = await post(id, 'answer', { list, option: 1 });
    expect([again.statusCode, again.json()], 'the request has its answer').toEqual([409, { error: 'answer_not_offered' }]);
    expect(open.received()).toBe('4');
    await waitFor(() => request(id) === undefined, 'the digit counts as an answer', TIMEOUT_MS);
  });

  // plan-unified_ui/REQ-68: a late tap must not answer the next request, also when it has the same options
  it('sends nothing for the list of the first request once a second one shows', async () => {
    const open = await start(['ALLOW 3 3', LIST_ON_SCREEN]);
    const { id } = open.session;
    permissionOpens(id);
    const first = request(id)!.list;
    expect(await answer(id, first, 1)).toBe(204);
    await waitFor(() => /ANSWERED:1[\s\S]*esc to cancel/.test(open.output()), 'the second list', TIMEOUT_MS);
    permissionOpens(id);
    expect(await answer(id, first, 1)).toBe(409);
    expect(await answer(id, request(id)!.list, 3)).toBe(204);
    await waitFor(() => open.output().includes('ANSWERED:3'), 'the second answer', TIMEOUT_MS);
    expect(open.received()).toBe('13');
  });

  // plan-unified_ui/REQ-68: a permission only
  it('sends nothing to a question of Claude, or with no open request', async () => {
    const open = await start(['QUESTION', 'enter to select']);
    const { id } = open.session;
    expect(await answer(id, 1, 1), 'no event yet').toBe(409);
    tracker.applyHookEvent(id, { hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion' });
    expect(await answer(id, request(id)!.list, 1)).toBe(409);
    expect(open.received()).toBe('');
  });

  // answer-route, contract
  it('refuses an invalid body, an unknown session and an ended one', async () => {
    const { session } = await start(['ALLOW 3', LIST_ON_SCREEN]);
    permissionOpens(session.id);
    const { list } = request(session.id)!;
    for (const body of [{}, { list }, { option: 1 }, { list, option: '1' }, { list, option: 1.5 }, { list: null, option: 1 }]) {
      const refused = await post(session.id, 'answer', body);
      expect([refused.statusCode, refused.json()], JSON.stringify(body)).toEqual([400, { error: 'invalid_answer' }]);
    }
    expect(await answer('no-such-session', list, 1)).toBe(404);
    session.stop();
    await waitFor(() => session.exited, 'exit', TIMEOUT_MS);
    expect(await answer(session.id, list, 1)).toBe(409);
  });
});
