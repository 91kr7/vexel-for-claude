// Tests of plan-remote_access, batches login and disconnection: LoginRegister spec, with a clock that the test sets.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOGIN_MS, LoginRegister, type RemoteLogin } from './login-register.js';

const HOUR = 60 * 60 * 1000;

let logins: LoginRegister;
const socket = () => ({ destroy: vi.fn() });
const found = (token: string) => logins.find(token) as RemoteLogin;

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-12-25T10:00:00Z') });
  logins = new LoginRegister({ now: () => Date.now() });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('LoginRegister', () => {
  // decision "Login token": 32 random bytes
  it('gives a new token of 32 random bytes in base64url for each login', () => {
    const tokens = Array.from({ length: 50 }, () => logins.create());
    for (const token of tokens) {
      expect(token).toMatch(/^[\w-]{43}$/);
      expect(Buffer.from(token, 'base64url')).toHaveLength(32);
    }
    expect(new Set(tokens).size).toBe(50);
  });

  // plan-remote_access/REQ-27
  it('finds a login only by its exact token', () => {
    const token = logins.create();
    expect(logins.find(token)).toBeDefined();
    for (const wrong of [undefined, '', `${token}A`, token.slice(1), token.toLowerCase() + '=', found(token).tokenHash, '__proto__', 'constructor'])
      expect(logins.find(wrong), String(wrong)).toBeUndefined();
  });

  // decision "Login token": the register keeps only the SHA-256
  it('keeps no token', () => {
    const token = logins.create();
    const seen = JSON.stringify(found(token), (_key, value: unknown) => (value instanceof Set ? [...value] : value));
    expect(seen).not.toContain(token);
  });

  // plan-remote_access/REQ-31
  it('ends a login 24 hours after it was made, also when it is used all the time', () => {
    expect(LOGIN_MS).toBe(24 * HOUR);
    const token = logins.create();
    for (let hour = 1; hour < 24; hour += 1) {
      vi.setSystemTime(Date.now() + HOUR);
      expect(logins.find(token), `after ${hour} hours`).toBeDefined();
    }
    vi.setSystemTime(Date.now() + HOUR - 1000);
    expect(logins.find(token)).toBeDefined();
    vi.setSystemTime(Date.now() + 1000);
    expect(logins.find(token)).toBeUndefined();
  });

  // plan-remote_access/REQ-31: the live streams end with no request
  it('closes the connections at the expiry, and only those of the expired login', () => {
    const first = socket();
    logins.hold(found(logins.create()), first);
    vi.advanceTimersByTime(HOUR);
    const second = socket();
    logins.hold(found(logins.create()), second);
    vi.advanceTimersByTime(23 * HOUR - 1000);
    expect(first.destroy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2100);
    expect(first.destroy).toHaveBeenCalled();
    expect(second.destroy).not.toHaveBeenCalled();
  });

  // spec LoginRegister: the check follows the clock, also after a sleep of the PC
  it('closes the connections soon after the clock jumps past the expiry', () => {
    const held = socket();
    logins.hold(found(logins.create()), held);
    vi.setSystemTime(Date.now() + 25 * HOUR);
    vi.advanceTimersByTime(1100);
    expect(held.destroy).toHaveBeenCalled();
  });

  // plan-remote_access/REQ-32
  it('end() ends that login only and closes its connections at once, except the kept one', () => {
    const [mine, other] = [logins.create(), logins.create()];
    const [stream, answering, foreign] = [socket(), socket(), socket()];
    const login = found(mine);
    logins.hold(login, stream);
    logins.hold(login, answering);
    logins.hold(found(other), foreign);
    logins.end(login, answering);
    expect(stream.destroy).toHaveBeenCalled();
    expect(answering.destroy).not.toHaveBeenCalled();
    expect(foreign.destroy).not.toHaveBeenCalled();
    expect(logins.find(mine)).toBeUndefined();
    expect(logins.find(other)).toBeDefined();
  });

  // plan-remote_access/REQ-31, REQ-32: no stream can start on a login that is over
  it('hold() closes a connection at once after end(), and within about 1 second after the expiry', () => {
    const ended = found(logins.create());
    logins.end(ended);
    const late = socket();
    logins.hold(ended, late);
    expect(late.destroy).toHaveBeenCalled();

    const expired = found(logins.create());
    vi.setSystemTime(Date.now() + LOGIN_MS);
    const later = socket();
    logins.hold(expired, later);
    vi.advanceTimersByTime(1100);
    expect(later.destroy).toHaveBeenCalled();
  });

  // spec LoginRegister: hold() returns its release
  it('does not close a released connection', () => {
    const login = found(logins.create());
    const released = socket();
    logins.hold(login, released)();
    expect(login.connections.size).toBe(0);
    logins.end(login);
    expect(released.destroy).not.toHaveBeenCalled();
  });

  // spec LoginRegister: one timer, only while a login exists
  it('runs one timer for all the logins, and none without a login', () => {
    expect(vi.getTimerCount()).toBe(0);
    const tokens = [logins.create(), logins.create(), logins.create()];
    expect(vi.getTimerCount()).toBe(1);
    logins.end(found(tokens[0]!));
    logins.end(found(tokens[1]!));
    expect(vi.getTimerCount()).toBe(1);
    logins.end(found(tokens[2]!));
    vi.advanceTimersByTime(1100);
    expect(vi.getTimerCount()).toBe(0);
    logins.create();
    vi.advanceTimersByTime(LOGIN_MS + 1100);
    expect(vi.getTimerCount()).toBe(0);
  });

  // plan-remote_access/REQ-38, REQ-39
  it('endAll() ends every login and closes all their connections at once, and a later login is valid', () => {
    const tokens = [logins.create(), logins.create(), logins.create()];
    const ended = tokens.map(found);
    const held = [socket(), socket(), socket()];
    logins.hold(ended[0]!, held[0]!);
    logins.hold(ended[0]!, held[1]!);
    logins.hold(ended[1]!, held[2]!);
    logins.endAll();
    for (const one of held) expect(one.destroy).toHaveBeenCalled();
    for (const token of tokens) expect(logins.find(token)).toBeUndefined();
    const late = socket();
    logins.hold(ended[2]!, late);
    expect(late.destroy).toHaveBeenCalled();

    const next = logins.create();
    const open = socket();
    logins.hold(found(next), open);
    vi.advanceTimersByTime(5000);
    expect(logins.find(next)).toBeDefined();
    expect(open.destroy).not.toHaveBeenCalled();
  });

  // spec LoginRegister: one timer, only while a login exists
  it('endAll() with no login does nothing, and leaves no timer', () => {
    logins.endAll();
    logins.create();
    logins.endAll();
    vi.advanceTimersByTime(1100);
    expect(vi.getTimerCount()).toBe(0);
  });

  // decision "Login in progress"
  it('startLogin() creates the login, except when endAll() ran in the meantime', () => {
    const kept = logins.startLogin();
    expect(logins.find(kept())).toBeDefined();

    const refused = [logins.startLogin(), logins.startLogin()];
    logins.endAll();
    const later = logins.startLogin();
    for (const finish of refused) expect(finish()).toBeUndefined();
    expect(logins.find(later())).toBeDefined();
    for (const finish of refused) expect(finish()).toBeUndefined();
  });

  // plan-remote_access/REQ-32: a logout of one client refuses no login of another one
  it('end() of another login does not refuse a login in progress', () => {
    const other = found(logins.create());
    const finish = logins.startLogin();
    logins.end(other);
    expect(logins.find(finish())).toBeDefined();
  });
});
