import { isPasswordHash, type PasswordHash } from './password-hash.js';
import type { PrivateFiles } from './private-files.js';

export interface RemoteAccessSettings {
  enabled: boolean;
  port?: number;
  username: string;
  password?: PasswordHash;
  publicAddress: string;
  /** Absent when it is the same as `port`. */
  publicPort?: number;
}

const SETTINGS_FILE = 'settings.json';
const EMPTY: RemoteAccessSettings = { enabled: false, username: '', publicAddress: '' };

function parseSettings(text: string): RemoteAccessSettings {
  const saved = JSON.parse(text) as Partial<Record<keyof RemoteAccessSettings, unknown>> | null;
  if (typeof saved !== 'object' || saved === null) throw new Error('not a settings object');
  const { enabled, port, username, password, publicAddress, publicPort } = saved;
  if (typeof enabled !== 'boolean' || typeof username !== 'string' || typeof publicAddress !== 'string') throw new Error('wrong value');
  if (port !== undefined && typeof port !== 'number') throw new Error('wrong port');
  if (publicPort !== undefined && typeof publicPort !== 'number') throw new Error('wrong public port');
  if (password !== undefined && !isPasswordHash(password)) throw new Error('wrong password hash');
  return { enabled, port, username, password, publicAddress, publicPort };
}

export class RemoteAccessStore {
  readonly #files: PrivateFiles;
  #settings: RemoteAccessSettings;
  #saving: Promise<unknown> = Promise.resolve();

  private constructor(files: PrivateFiles, settings: RemoteAccessSettings) {
    this.#files = files;
    this.#settings = settings;
  }

  static async load(files: PrivateFiles): Promise<RemoteAccessStore> {
    let settings = EMPTY;
    try {
      const text = await files.read(SETTINGS_FILE);
      if (text !== undefined) settings = parseSettings(text);
    } catch {
      // A broken or unreadable file keeps remote access off.
    }
    return new RemoteAccessStore(files, settings);
  }

  get(): Readonly<RemoteAccessSettings> {
    return this.#settings;
  }

  /** Returns the settings that the change replaced. */
  save(change: Partial<RemoteAccessSettings>): Promise<Readonly<RemoteAccessSettings>> {
    const write = async () => {
      const previous = this.#settings;
      const next = { ...previous, ...change };
      await this.#files.write(SETTINGS_FILE, `${JSON.stringify(next, null, 2)}\n`);
      this.#settings = next;
      return previous;
    };
    const saved = this.#saving.catch(() => undefined).then(write);
    this.#saving = saved;
    return saved;
  }
}
