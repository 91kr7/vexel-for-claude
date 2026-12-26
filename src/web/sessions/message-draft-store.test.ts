// Tests of plan-unified_ui, batch phone-writing: the message-draft-store spec, with a server that the test plays.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MessageDraftStore } from './message-draft-store';

const HELD = 'Claude is waiting for an answer. Answer first, then send your message.';
const PASTED = 'Claude asked for an answer before your message went out. Its text may already be in the terminal prompt.';
const PANEL = 'Claude Code shows a list or a panel. Answer or close it in the terminal, then send your message.';

const server = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const refusal = (status: number, body: object) => () => Promise.resolve(new Response(JSON.stringify(body), { status }));
const sent = () => Promise.resolve(new Response(null, { status: 204 }));

let store: MessageDraftStore;

beforeEach(() => {
  server.mockReset().mockImplementation(sent);
  vi.stubGlobal('fetch', server);
  store = new MessageDraftStore();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('MessageDraftStore', () => {
  // plan-unified_ui/REQ-69, REQ-74
  it('sends the text to its own session, empties that draft only, and tells the page', async () => {
    const changed = vi.fn();
    store.subscribe(changed);
    store.write('s1', '/help');
    store.write('s2', 'for the other one');
    changed.mockClear();
    expect(await store.send('s1')).toBe(true);
    expect(server).toHaveBeenCalledTimes(1);
    const [url, init] = server.mock.calls[0]!;
    expect([url, init.method, JSON.parse(String(init.body))]).toEqual(['/api/sessions/s1/message', 'POST', { text: '/help' }]);
    expect(store.get('s1')).toEqual({ text: '', sending: false });
    expect(store.get('s2')).toEqual({ text: 'for the other one', sending: false });
    expect(changed).toHaveBeenCalled();
  });

  // plan-unified_ui/REQ-70
  it.each(['', '  \n\t '])('sends nothing for %j', async (text) => {
    store.write('s1', text);
    expect(await store.send('s1')).toBe(false);
    expect(server).not.toHaveBeenCalled();
  });

  // plan-unified_ui/REQ-69: one tap too many sends one message
  it('takes no text and no second send while a message is on its way', async () => {
    let answer = (_response: Response): void => undefined;
    server.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    store.write('s1', 'hello');
    const first = store.send('s1');
    expect(store.get('s1').sending).toBe(true);
    expect(await store.send('s1')).toBe(false);
    store.write('s1', 'lost?');
    expect(store.get('s1').text).toBe('hello');
    answer(new Response(null, { status: 204 }));
    expect(await first).toBe(true);
    expect(server).toHaveBeenCalledTimes(1);
  });

  // plan-unified_ui/REQ-71, REQ-73
  it.each<[string, () => Promise<Response>, 'held' | 'failed', string]>([
    ['an open request', refusal(409, { error: 'request_open' }), 'held', HELD],
    ['a request that opened after the paste', refusal(409, { error: 'request_open', pasted: true }), 'held', PASTED],
    ['a panel', refusal(409, { error: 'panel_open' }), 'held', PANEL],
    ['a panel that opened after the paste', refusal(409, { error: 'panel_open', pasted: true }), 'held', PASTED],
    ['an unknown session', refusal(404, { error: 'session_not_found' }), 'failed', 'The session no longer exists.'],
    ['an ended session', refusal(409, { error: 'session_ended' }), 'failed', 'The session has ended.'],
    ['no connection', () => Promise.reject(new TypeError('Failed to fetch')), 'failed', 'Cannot reach the PC. Your message is still here.'],
    ['another answer', () => Promise.resolve(new Response('oops', { status: 500 })), 'failed', 'Could not send the message.'],
  ])('keeps the text and says why after %s', async (_name, answer, kind, text) => {
    server.mockImplementation(answer);
    const answers: [string, boolean][] = [];
    store.onSendAnswer((sessionId, held) => answers.push([sessionId, held]));
    store.write('s1', '1 file is missing');
    expect(await store.send('s1')).toBe(false);
    expect(store.get('s1')).toEqual({ text: '1 file is missing', sending: false, problem: { kind, text } });
    // plan-unified_ui/REQ-75: only a refusal for a request or a panel, or a sent message, says something about the hold
    const held: [string, boolean][] = kind === 'held' ? [['s1', true]] : [];
    expect(answers).toEqual(held);
    server.mockImplementation(sent);
    expect(await store.send('s1'), 'the same text goes out later').toBe(true);
    expect(store.get('s1')).toEqual({ text: '', sending: false });
    expect(answers).toEqual([...held, ['s1', false]]);
  });

  // plan-unified_ui/REQ-73: the time limit is the one the store asks for, ended by the test
  it('keeps the text when the PC gives no answer in 10 s', async () => {
    const limit = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(limit.signal);
    server.mockImplementation((_url, init) => new Promise((_resolve, reject) => init.signal!.addEventListener('abort', () => reject(new Error('aborted')))));
    store.write('s1', 'hello');
    const result = store.send('s1');
    limit.abort();
    expect(await result).toBe(false);
    expect(timeout).toHaveBeenCalledWith(10_000);
    expect(store.get('s1')).toMatchObject({
      text: 'hello',
      problem: { kind: 'failed', text: 'The PC did not answer. Check the terminal before you send your message again.' },
    });
  });

  // plan-unified_ui/REQ-71: the end of a request removes its reason, not another one
  it('release removes a held problem, keeps a failed one and the text, and typing removes both', async () => {
    store.write('s1', 'hello');
    server.mockImplementation(refusal(409, { error: 'request_open' }));
    await store.send('s1');
    store.release('s1');
    expect(store.get('s1')).toEqual({ text: 'hello', sending: false });
    server.mockImplementation(refusal(409, { error: 'session_ended' }));
    await store.send('s1');
    store.release('s1');
    expect(store.get('s1').problem?.kind).toBe('failed');
    store.write('s1', 'hello again');
    expect(store.get('s1')).toEqual({ text: 'hello again', sending: false });
  });
});
