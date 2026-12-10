// @vitest-environment jsdom
// Tests of SessionRestoreSection, from its spec: a fake fetch stands in for SessionRestoreRoute.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionRestoreSection } from './SessionRestoreSection';
import { mount, run, unmountAll } from './settings-test-support';

const RESTORE = 'Restore open sessions at startup';
const RESTORE_HINT = 'The sessions that are open when you quit resume at the next start. Work in progress stops when you quit.';
const WSL = 'Start WSL to restore its sessions';
const WSL_HINT = 'Starts a stopped WSL distribution when it had open sessions. When off, those sessions stay in the history.';
const READ_ERROR = 'Could not read these settings.';
const SAVE_ERROR = 'Could not save this setting. Try again.';

interface Choices {
  enabled: boolean;
  startDistributions?: boolean;
}

interface Call {
  method: string;
  body: unknown;
  answer: (status: number, body?: unknown) => void;
  fail: () => void;
}

let calls: Call[];

beforeEach(() => {
  calls = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init: RequestInit = {}) => {
      expect(url).toBe('/api/session-restore');
      return new Promise<Response>((resolve, reject) => {
        calls.push({
          method: init.method ?? 'GET',
          body: init.body === undefined ? undefined : JSON.parse(String(init.body)),
          answer: (status, body = {}) => resolve(new Response(JSON.stringify(body), { status })),
          fail: () => reject(new TypeError('Failed to fetch')),
        });
      });
    }),
  );
});

afterEach(() => {
  unmountAll();
  vi.unstubAllGlobals();
});

const names = (host: HTMLElement) => [...host.querySelectorAll('[role="switch"]')].map((element) => element.textContent?.trim());
const control = (host: HTMLElement, name: string) =>
  [...host.querySelectorAll<HTMLButtonElement>('[role="switch"]')].find((element) => element.textContent?.trim() === name) as HTMLButtonElement;
const look = (host: HTMLElement, name: string) => ({ on: control(host, name).getAttribute('aria-checked'), disabled: control(host, name).disabled });
const click = (host: HTMLElement, name: string) => run(() => control(host, name).click());
const hintOf = (host: HTMLElement, name: string) =>
  document.getElementById(control(host, name).getAttribute('aria-describedby') ?? '')?.textContent?.trim();
const alertText = (host: HTMLElement) => host.querySelector('[role="alert"]')?.textContent?.trim() ?? null;
const until = (check: () => void) => vi.waitFor(check);
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

async function loadedAs(choices: Choices): Promise<HTMLElement> {
  const host = mount(<SessionRestoreSection />);
  calls[0]?.answer(200, choices);
  await until(() => expect(control(host, RESTORE).disabled).toBe(false));
  return host;
}

describe('SessionRestoreSection, the restore switch', () => {
  it('is alone when the server gives no startDistributions, described by its hint', async () => {
    const host = await loadedAs({ enabled: true });
    expect(names(host)).toEqual([RESTORE]);
    expect(hintOf(host, RESTORE)).toBe(RESTORE_HINT);
    expect(host.textContent).not.toContain(WSL_HINT);
    expect(alertText(host)).toBeNull();
  });

  it('is alone, off and disabled while the choices load, and a click does nothing', () => {
    const host = mount(<SessionRestoreSection />);
    expect(calls.map((call) => call.method)).toEqual(['GET']);
    expect(names(host)).toEqual([RESTORE]);
    expect(look(host, RESTORE)).toEqual({ on: 'false', disabled: true });
    click(host, RESTORE);
    expect(calls).toHaveLength(1);
    expect(alertText(host)).toBeNull();
  });

  it.each([true, false])('shows the loaded choice (%s)', async (enabled) => {
    expect(look(await loadedAs({ enabled }), RESTORE)).toEqual({ on: String(enabled), disabled: false });
  });

  it.each([
    ['an error answer', (call: Call) => call.answer(500)],
    ['no answer', (call: Call) => call.fail()],
    ['an answer without the choice', (call: Call) => call.answer(200, {})],
  ])('stays off and disabled with an error when the load fails: %s', async (_case, fail) => {
    const host = mount(<SessionRestoreSection />);
    fail(calls[0] as Call);
    await until(() => expect(alertText(host)).toBe(READ_ERROR));
    expect(names(host)).toEqual([RESTORE]);
    expect(look(host, RESTORE)).toEqual({ on: 'false', disabled: true });
  });

  it.each([true, false])('a click shows the new value at once and saves only that choice (from %s)', async (before) => {
    const host = await loadedAs({ enabled: before, startDistributions: true });
    click(host, RESTORE);
    expect(look(host, RESTORE).on).toBe(String(!before));
    expect(calls.slice(1).map(({ method, body }) => ({ method, body }))).toEqual([{ method: 'PUT', body: { enabled: !before } }]);
    calls[1]?.answer(200, { enabled: !before, startDistributions: true });
    await settle();
    expect(look(host, RESTORE).on).toBe(String(!before));
    expect(alertText(host)).toBeNull();
  });

  it('during the save another click, on either switch, does nothing; after it the click works', async () => {
    const host = await loadedAs({ enabled: false, startDistributions: false });
    click(host, RESTORE);
    click(host, RESTORE);
    click(host, WSL);
    expect(calls).toHaveLength(2);
    expect([look(host, RESTORE).on, look(host, WSL).on]).toEqual(['true', 'false']);
    calls[1]?.answer(200, { enabled: true, startDistributions: false });
    await settle();
    click(host, RESTORE);
    expect(calls).toHaveLength(3);
    expect(calls[2]?.body).toEqual({ enabled: false });
  });

  it.each([
    ['an error answer', (call: Call) => call.answer(500)],
    ['no answer', (call: Call) => call.fail()],
  ])('goes back with an error when the save fails: %s; the next click tries again', async (_case, fail) => {
    const host = await loadedAs({ enabled: false });
    click(host, RESTORE);
    fail(calls[1] as Call);
    await until(() => expect(alertText(host)).toBe(SAVE_ERROR));
    expect(look(host, RESTORE)).toEqual({ on: 'false', disabled: false });
    click(host, RESTORE);
    expect(calls[2]?.body).toEqual({ enabled: true });
    calls[2]?.answer(200, { enabled: true });
    await settle();
    expect(look(host, RESTORE).on).toBe('true');
    expect(alertText(host)).toBeNull();
  });
});

describe('SessionRestoreSection, the WSL switch', () => {
  it('follows the restore switch when the server gives startDistributions, described by its hint', async () => {
    const host = await loadedAs({ enabled: true, startDistributions: false });
    expect(names(host)).toEqual([RESTORE, WSL]);
    expect(hintOf(host, RESTORE)).toBe(RESTORE_HINT);
    expect(hintOf(host, WSL)).toBe(WSL_HINT);
  });

  it.each([true, false])('is disabled while the restore switch is off, and keeps showing its saved value (%s)', async (startDistributions) => {
    const host = await loadedAs({ enabled: false, startDistributions });
    expect(look(host, WSL)).toEqual({ on: String(startDistributions), disabled: true });
    click(host, WSL);
    expect(calls).toHaveLength(1);
  });

  it('turns on and off with the restore switch, its value unchanged', async () => {
    const host = await loadedAs({ enabled: true, startDistributions: true });
    expect(look(host, WSL)).toEqual({ on: 'true', disabled: false });
    click(host, RESTORE);
    expect(look(host, WSL)).toEqual({ on: 'true', disabled: true });
    calls[1]?.answer(200, { enabled: false, startDistributions: true });
    await settle();
    expect(look(host, WSL)).toEqual({ on: 'true', disabled: true });
    click(host, RESTORE);
    expect(look(host, WSL)).toEqual({ on: 'true', disabled: false });
  });

  it.each([true, false])('a click shows the new value at once and saves only that choice (from %s)', async (before) => {
    const host = await loadedAs({ enabled: true, startDistributions: before });
    click(host, WSL);
    expect(look(host, WSL)).toEqual({ on: String(!before), disabled: false });
    expect(calls.slice(1).map(({ method, body }) => ({ method, body }))).toEqual([{ method: 'PUT', body: { startDistributions: !before } }]);
    calls[1]?.answer(200, { enabled: true, startDistributions: !before });
    await settle();
    expect(look(host, WSL).on).toBe(String(!before));
    expect(look(host, RESTORE).on).toBe('true');
  });

  it('goes back with an error when the save fails', async () => {
    const host = await loadedAs({ enabled: true, startDistributions: false });
    click(host, WSL);
    calls[1]?.answer(500);
    await until(() => expect(alertText(host)).toBe(SAVE_ERROR));
    expect(look(host, WSL)).toEqual({ on: 'false', disabled: false });
    expect(look(host, RESTORE)).toEqual({ on: 'true', disabled: false });
  });
});
