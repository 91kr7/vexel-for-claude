// Tests of plan-remote_access, batch remote-access-settings: PasswordHash spec.
import { scryptSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { hashPassword, isPasswordHash, normalizePassword } from './password-hash.js';
import { PASSWORD } from './remote-test-support.js';

const bytes = (text: string) => Buffer.from(text, 'base64');
const scryptOf = (text: string, salt: string) =>
  scryptSync(text, bytes(salt), 32, { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }).toString('base64');

describe('PasswordHash', () => {
  // plan-remote_access/REQ-16
  it('gives the scrypt hash of the password with its parameters, and never the password', async () => {
    const hash = await hashPassword(PASSWORD);
    expect(Object.keys(hash).sort()).toEqual(['N', 'algorithm', 'hash', 'p', 'r', 'salt']);
    expect(hash).toMatchObject({ algorithm: 'scrypt', N: 131072, r: 8, p: 1 });
    expect(bytes(hash.salt)).toHaveLength(16);
    expect(bytes(hash.hash)).toHaveLength(32);
    expect(hash.hash).toBe(scryptOf(PASSWORD, hash.salt));
    expect(JSON.stringify(hash)).not.toContain(PASSWORD);
  });

  // plan-remote_access/REQ-16
  it('uses a new salt at each call', async () => {
    const [first, second] = await Promise.all([hashPassword(PASSWORD), hashPassword(PASSWORD)]);
    expect(first.salt).not.toBe(second.salt);
    expect(first.hash).not.toBe(second.hash);
  });

  // spec PasswordHash: Unicode NFC
  it('normalizes the text to NFC before the hash', async () => {
    const composed = 'perch\u00e9 no, dimmi';
    const decomposed = 'perche\u0301 no, dimmi';
    expect(normalizePassword(decomposed)).toBe(composed);
    const hash = await hashPassword(decomposed);
    expect(hash.hash).toBe(scryptOf(composed, hash.salt));
  });

  // spec PasswordHash: the hash does not block the server
  it('lets other work run during the hash', async () => {
    let turns = 0;
    const timer = setInterval(() => (turns += 1), 1);
    await hashPassword(PASSWORD);
    clearInterval(timer);
    expect(turns).toBeGreaterThan(5);
  });

  // spec PasswordHash: isPasswordHash
  it('accepts only an object with all the fields, whole positive costs and non-empty texts', () => {
    const good = { algorithm: 'scrypt', N: 131072, r: 8, p: 1, salt: 'c2FsdA==', hash: 'aGFzaA==' };
    expect(isPasswordHash(good)).toBe(true);
    for (const field of Object.keys(good)) expect(isPasswordHash({ ...good, [field]: undefined }), `no ${field}`).toBe(false);
    for (const change of [{ algorithm: 'md5' }, { N: 0 }, { N: 1.5 }, { r: -8 }, { p: '1' }, { salt: '' }, { hash: '' }, { hash: 7 }])
      expect(isPasswordHash({ ...good, ...change }), JSON.stringify(change)).toBe(false);
    for (const value of [undefined, null, PASSWORD, 3, []]) expect(isPasswordHash(value)).toBe(false);
  });
});
