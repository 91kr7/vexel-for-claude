// Tests of plan-remote_access, batch login: PasswordHash spec, the part of CredentialCheck. The real scrypt and comparison run, counted.
import * as crypto from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CredentialCheck, hashPassword, type SavedCredentials } from './password-hash.js';
import { PASSWORD, cheapHash } from './remote-test-support.js';

const counted = vi.hoisted(() => ({ running: 0, highest: 0 }));

vi.mock('node:crypto', async (original) => {
  const real = await original<typeof crypto>();
  const scrypt = vi.fn((password: crypto.BinaryLike, salt: crypto.BinaryLike, length: number, options: crypto.ScryptOptions, done: (error: Error | null, key: Buffer) => void) => {
    counted.running += 1;
    counted.highest = Math.max(counted.highest, counted.running);
    real.scrypt(password, salt, length, options, (error, key) => {
      counted.running -= 1;
      done(error, key);
    });
  });
  return { ...real, scrypt, timingSafeEqual: vi.fn(real.timingSafeEqual) };
});

const scrypt = vi.mocked(crypto.scrypt);
const compare = vi.mocked(crypto.timingSafeEqual);
let saved: SavedCredentials;
let check: CredentialCheck;

beforeEach(() => {
  counted.highest = 0;
  saved = { username: 'anna', password: cheapHash(PASSWORD) };
  check = new CredentialCheck(() => saved);
  vi.clearAllMocks();
});

describe('CredentialCheck', () => {
  // plan-remote_access/REQ-26
  it('accepts only the right username with the right password', async () => {
    expect(await check.check('anna', PASSWORD)).toBe(true);
    for (const [username, password] of [
      ['bruno', PASSWORD],
      ['Anna', PASSWORD],
      ['anna ', PASSWORD],
      ['', PASSWORD],
      ['anna', `${PASSWORD} `],
      ['anna', PASSWORD.toUpperCase()],
      ['anna', PASSWORD.slice(0, -1)],
      ['anna', ''],
      ['', ''],
      ['a'.repeat(3000), PASSWORD],
    ] as const)
      expect(await check.check(username, password), `${username.slice(0, 10)} / ${password}`).toBe(false);
  });

  // plan-remote_access/REQ-16, REQ-26: with the default parameters
  it('accepts the password of hashPassword(), in either Unicode form', async () => {
    saved = { username: 'anna', password: await hashPassword('perch\u00e9 no, dimmi') };
    expect(await check.check('anna', 'perche\u0301 no, dimmi')).toBe(true);
    expect(await check.check('anna', 'perche no, dimmi')).toBe(false);
  });

  // plan-remote_access/REQ-28: the work does not say which field was wrong
  it('runs one scrypt with the same cost and the same comparisons, whatever is wrong', async () => {
    const work: unknown[] = [];
    for (const [username, password] of [
      ['anna', PASSWORD],
      ['anna', 'wrong password'],
      ['bruno', PASSWORD],
      ['bruno', 'wrong password'],
    ] as const) {
      vi.clearAllMocks();
      await check.check(username, password);
      expect(scrypt, `${username} / ${password}`).toHaveBeenCalledTimes(1);
      const { N, r, p } = scrypt.mock.calls[0]![3] as crypto.ScryptOptions;
      work.push({ N, r, p, comparisons: compare.mock.calls.length });
    }
    expect(compare).toHaveBeenCalledTimes(2);
    for (const one of work) expect(one).toEqual(work[0]);
  });

  // spec PasswordHash: no saved password
  it('refuses every login with no saved password or username, and still runs one scrypt', async () => {
    saved = { username: 'anna' };
    expect(await check.check('anna', '')).toBe(false);
    expect(await check.check('anna', PASSWORD)).toBe(false);
    expect(scrypt).toHaveBeenCalledTimes(2);
    saved = { username: '' };
    expect(await check.check('', '')).toBe(false);
  });

  // spec PasswordHash: saved() gives the current values
  it('follows a change of the saved values', async () => {
    saved = { username: 'bruno', password: cheapHash('another long password') };
    expect(await check.check('anna', PASSWORD)).toBe(false);
    expect(await check.check('bruno', 'another long password')).toBe(true);
  });

  // plan-remote_access/REQ-30: a bounded queue
  it('runs one check at a time, lets 10 wait, and rejects a further one', async () => {
    const waiting: Promise<boolean>[] = [];
    for (let index = 0; index < 11; index += 1) {
      expect(check.full, `before check ${index + 1}`).toBe(false);
      waiting.push(check.check('anna', index === 10 ? PASSWORD : 'wrong password'));
    }
    expect(check.full).toBe(true);
    await expect(check.check('anna', PASSWORD)).rejects.toThrow();
    expect(await Promise.all(waiting)).toEqual([...Array<boolean>(10).fill(false), true]);
    expect(counted.highest).toBe(1);
    expect(check.full).toBe(false);
    expect(await check.check('anna', PASSWORD)).toBe(true);
  });

  // spec PasswordHash: a check that fails does not hold the queue
  it('goes on after a check that cannot run', async () => {
    saved = { username: 'anna', password: { ...cheapHash(PASSWORD), N: 3 } };
    for (let index = 0; index < 12; index += 1) await check.check('anna', PASSWORD).catch((error: Error) => expect(error.message).not.toContain(PASSWORD));
    expect(check.full).toBe(false);
    saved = { username: 'anna', password: cheapHash(PASSWORD) };
    expect(await check.check('anna', PASSWORD)).toBe(true);
  });
});
