import { randomBytes, scrypt } from 'node:crypto';

export interface PasswordHash {
  algorithm: 'scrypt';
  N: number;
  r: number;
  p: number;
  salt: string;
  hash: string;
}

const COST = { N: 2 ** 17, r: 8, p: 1 };
const SALT_BYTES = 16;
const HASH_BYTES = 32;
// scrypt needs 128 * N * r bytes, more than the default limit of Node.
const MAX_MEMORY = 2 * 128 * COST.N * COST.r;

export function normalizePassword(password: string): string {
  return password.normalize('NFC');
}

export async function hashPassword(password: string): Promise<PasswordHash> {
  const salt = randomBytes(SALT_BYTES);
  const hash = await new Promise<Buffer>((resolve, reject) => {
    scrypt(normalizePassword(password), salt, HASH_BYTES, { ...COST, maxmem: MAX_MEMORY }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
  return { algorithm: 'scrypt', ...COST, salt: salt.toString('base64'), hash: hash.toString('base64') };
}

export function isPasswordHash(value: unknown): value is PasswordHash {
  if (typeof value !== 'object' || value === null) return false;
  const { algorithm, N, r, p, salt, hash } = value as Record<string, unknown>;
  return (
    algorithm === 'scrypt' &&
    [N, r, p].every((cost) => typeof cost === 'number' && Number.isInteger(cost) && cost > 0) &&
    [salt, hash].every((text) => typeof text === 'string' && text !== '')
  );
}
