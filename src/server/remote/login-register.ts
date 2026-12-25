import { createHash, randomBytes } from 'node:crypto';

interface Connection {
  destroy(): unknown;
}

export interface RemoteLogin {
  readonly tokenHash: string;
  readonly expiresAt: number;
  readonly connections: Set<{ socket: Connection }>;
}

const TOKEN_BYTES = 32;
export const LOGIN_MS = 24 * 60 * 60 * 1000;
const EXPIRY_CHECK_MS = 1000;

const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');

export class LoginRegister {
  readonly #now: () => number;
  readonly #logins = new Map<string, RemoteLogin>();
  #expiryCheck: NodeJS.Timeout | undefined;
  #timesEnded = 0;

  constructor({ now = Date.now }: { now?: () => number } = {}) {
    this.#now = now;
  }

  /** Returns the token of the new login; only its hash is kept. */
  create(): string {
    const token = randomBytes(TOKEN_BYTES).toString('base64url');
    const tokenHash = hashOf(token);
    this.#logins.set(tokenHash, { tokenHash, expiresAt: this.#now() + LOGIN_MS, connections: new Set() });
    // A single 24-hour timer would stop during a sleep of the PC.
    this.#expiryCheck ??= setInterval(() => this.#endExpired(), EXPIRY_CHECK_MS).unref();
    return token;
  }

  /** Called before a password check; the result creates the login, unless `endAll` ran in the meantime. */
  startLogin(): () => string | undefined {
    const timesEnded = this.#timesEnded;
    return () => (timesEnded === this.#timesEnded ? this.create() : undefined);
  }

  find(token: string | undefined): RemoteLogin | undefined {
    const login = token === undefined ? undefined : this.#logins.get(hashOf(token));
    if (!login || this.#now() < login.expiresAt) return login;
    this.end(login);
    return undefined;
  }

  /** Binds a connection to the login; the result releases it. */
  hold(login: RemoteLogin, socket: Connection): () => void {
    if (this.#logins.get(login.tokenHash) !== login) {
      socket.destroy();
      return () => undefined;
    }
    const connection = { socket };
    login.connections.add(connection);
    return () => login.connections.delete(connection);
  }

  end(login: RemoteLogin, keep?: Connection): void {
    this.#logins.delete(login.tokenHash);
    if (this.#logins.size === 0) {
      clearInterval(this.#expiryCheck);
      this.#expiryCheck = undefined;
    }
    for (const { socket } of login.connections) if (socket !== keep) socket.destroy();
    login.connections.clear();
  }

  endAll(): void {
    this.#timesEnded += 1;
    for (const login of [...this.#logins.values()]) this.end(login);
  }

  #endExpired(): void {
    const time = this.#now();
    for (const login of [...this.#logins.values()]) if (time >= login.expiresAt) this.end(login);
  }
}
