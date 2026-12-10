// Tests of SessionRestoreRoute, from its spec.
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { registerSessionRestoreRoute } from './session-restore-route.js';
import type { SessionRestoreChoices } from './session-restore.js';

let app: FastifyInstance;
let choices: SessionRestoreChoices;
let saveEnds: Promise<void>;
const choose = vi.fn(async (change: Partial<SessionRestoreChoices>) => {
  choices = { ...choices, ...change };
  await saveEnds;
});

function serve(wsl: boolean, initial: SessionRestoreChoices = { enabled: false, startDistributions: false }): void {
  choices = initial;
  saveEnds = Promise.resolve();
  app = Fastify();
  registerSessionRestoreRoute(app, {
    restore: {
      get choices() {
        return { ...choices };
      },
      choose,
    },
    wsl,
  });
}

afterEach(async () => {
  choose.mockClear();
  await app.close();
});

const get = () => app.inject({ method: 'GET', url: '/api/session-restore' });
const put = (payload?: string) =>
  app.inject({ method: 'PUT', url: '/api/session-restore', ...(payload !== undefined && { payload, headers: { 'content-type': 'application/json' } }) });

describe('SessionRestoreRoute on Windows', () => {
  it.each([
    { enabled: true, startDistributions: false },
    { enabled: false, startDistributions: true },
  ])('GET gives both choices: %j', async (initial) => {
    serve(true, initial);
    const response = await get();
    expect([response.statusCode, response.json()]).toEqual([200, initial]);
  });

  it.each([
    [{ enabled: true }, { enabled: true, startDistributions: false }],
    [{ startDistributions: true }, { enabled: false, startDistributions: true }],
    [{ enabled: true, startDistributions: true }, { enabled: true, startDistributions: true }],
  ])('PUT %j sets only the given choices and gives both', async (change, result) => {
    serve(true);
    const response = await put(JSON.stringify(change));
    expect([response.statusCode, response.json()]).toEqual([200, result]);
    expect(choose.mock.calls).toEqual([[change]]);
    expect((await get()).json()).toEqual(result);
  });

  it('PUT turns a choice off', async () => {
    serve(true, { enabled: true, startDistributions: true });
    expect((await put('{"enabled":false}')).json()).toEqual({ enabled: false, startDistributions: true });
  });

  it('PUT answers only once the choice is saved', async () => {
    serve(true);
    let finish = () => {};
    saveEnds = new Promise((resolve) => (finish = resolve));
    let answered = false;
    const response = put('{"enabled":true}').then((result) => {
      answered = true;
      return result;
    });
    await vi.waitFor(() => expect(choose).toHaveBeenCalledTimes(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(answered).toBe(false);
    finish();
    expect((await response).statusCode).toBe(200);
  });

  it('PUT answers no success when the save fails', async () => {
    serve(true);
    choose.mockImplementationOnce(() => Promise.reject(new Error('disk full')));
    expect((await put('{"enabled":true}')).statusCode).toBeGreaterThanOrEqual(500);
  });
});

describe('SessionRestoreRoute elsewhere', () => {
  it('GET gives "enabled" only', async () => {
    serve(false, { enabled: true, startDistributions: true });
    const response = await get();
    expect([response.statusCode, response.json()]).toEqual([200, { enabled: true }]);
  });

  it('PUT sets "enabled" and gives it alone', async () => {
    serve(false);
    const response = await put('{"enabled":true}');
    expect([response.statusCode, response.json()]).toEqual([200, { enabled: true }]);
    expect(choose.mock.calls).toEqual([[{ enabled: true }]]);
  });

  it.each(['{"startDistributions":true}', '{"startDistributions":false}', '{"enabled":true,"startDistributions":true}'])(
    'PUT %s is refused with 400 invalid_choice, and nothing changes',
    async (body) => {
      serve(false);
      const response = await put(body);
      expect([response.statusCode, response.json()]).toEqual([400, { error: 'invalid_choice' }]);
      expect(choose).not.toHaveBeenCalled();
    },
  );
});

describe.each([true, false])('SessionRestoreRoute refuses an invalid body (Windows: %s)', (wsl) => {
  it.each([
    ['{}'],
    ['{"other":true}'],
    ['{"enabled":"true"}'],
    ['{"enabled":1}'],
    ['{"enabled":null}'],
    ['{"startDistributions":"true"}'],
    ['{"enabled":true,"startDistributions":null}'],
    ['{"enabled":"no","startDistributions":true}'],
    ['null'],
    ['[]'],
    ['"true"'],
    [undefined],
  ])('%s', async (body) => {
    serve(wsl);
    const response = await put(body);
    expect([response.statusCode, response.json()]).toEqual([400, { error: 'invalid_choice' }]);
    expect(choose).not.toHaveBeenCalled();
  });
});
