import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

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
const MAX_WAITING_CHECKS = 10;

export function normalizePassword(password: string): string {
  return password.normalize('NFC');
}

function derive(password: string, salt: Buffer, { N, r, p }: typeof COST): Promise<Buffer> {
  // scrypt needs 128 * N * r bytes, more than the default limit of Node.
  const maxmem = 2 * 128 * N * r;
  return new Promise((resolve, reject) => {
    scrypt(normalizePassword(password), salt, HASH_BYTES, { N, r, p, maxmem }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string): Promise<PasswordHash> {
  const salt = randomBytes(SALT_BYTES);
  const hash = await derive(password, salt, COST);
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

export interface SavedCredentials {
  username: string;
  password?: PasswordHash;
}

const sha256 = (text: string) => createHash('sha256').update(text).digest();

/** Checks one username and password at a time, against the saved ones. */
export class CredentialCheck {
  readonly #saved: () => SavedCredentials;
  #unfinished = 0;
  #last: Promise<unknown> = Promise.resolve();

  constructor(saved: () => SavedCredentials) {
    this.#saved = saved;
  }

  /** While `true`, a further check is refused. */
  get full(): boolean {
    return this.#unfinished > MAX_WAITING_CHECKS;
  }

  async check(username: string, password: string): Promise<boolean> {
    if (this.full) throw new Error('Too many password checks');
    this.#unfinished += 1;
    const result = this.#last.then(() => this.#run(username, password));
    this.#last = result.catch(() => undefined);
    try {
      return await result;
    } finally {
      this.#unfinished -= 1;
    }
  }

  async #run(username: string, password: string): Promise<boolean> {
    const saved = this.#saved();
    const salt = saved.password ? Buffer.from(saved.password.salt, 'base64') : Buffer.alloc(SALT_BYTES);
    const expected = Buffer.from(saved.password?.hash ?? '', 'base64');
    // Both comparisons always run, so the time does not tell which value was wrong.
    const hash = await derive(password, salt, saved.password ?? COST);
    const sameUsername = timingSafeEqual(sha256(username), sha256(saved.username));
    const samePassword = expected.length === HASH_BYTES && timingSafeEqual(hash, expected);
    return sameUsername && samePassword;
  }
}
