import { isIPv6 } from 'node:net';
import type { CertificateAuthority, ServerCredentials } from './certificate-authority.js';
import type { RemoteAccessStore } from './remote-access-store.js';
import { openRemoteListener, type RemoteListener } from './remote-listener.js';
import { checkRemoteSettings } from './remote-settings-check.js';

export type RemoteAccessStatus = { status: 'off' } | { status: 'active'; address: string } | { status: 'not_active'; reason: string };

export interface RemoteAccessControlOptions {
  store: RemoteAccessStore;
  authority: Pick<CertificateAuthority, 'serverCredentials'>;
  localPort: number;
  onFailure?: (reason: string, error?: unknown) => void;
}

const DEFAULT_HTTPS_PORT = 443;

function addressOf(publicAddress: string, port: number): string {
  const host = isIPv6(publicAddress) ? `[${publicAddress}]` : publicAddress;
  return port === DEFAULT_HTTPS_PORT ? `https://${host}` : `https://${host}:${port}`;
}

function listenReason(error: unknown, port: number): string {
  const code = (error as NodeJS.ErrnoException).code;
  if (code === 'EADDRINUSE') return `Port ${port} is already in use.`;
  if (code === 'EACCES' || code === 'EPERM') return `Port ${port} is not allowed for this user. Choose a port above 1023.`;
  return `Port ${port} could not be opened.`;
}

export class RemoteAccessControl {
  readonly #options: RemoteAccessControlOptions;
  #listener: { address: string; close: RemoteListener['close'] } | undefined;
  #status: RemoteAccessStatus = { status: 'off' };
  #stopped = false;
  #queue: Promise<void> = Promise.resolve();

  constructor(options: RemoteAccessControlOptions) {
    this.#options = options;
  }

  /** Brings the listener in line with the saved settings. It never rejects. */
  apply(): Promise<void> {
    return this.#enqueue(() => this.#follow());
  }

  /** The status after the operations already asked for. */
  async status(): Promise<RemoteAccessStatus> {
    await this.#queue;
    return this.#status;
  }

  stop(): Promise<void> {
    this.#stopped = true;
    return this.#enqueue(async () => {
      await this.#close();
      this.#status = { status: 'off' };
    });
  }

  #enqueue(operation: () => Promise<void>): Promise<void> {
    this.#queue = this.#queue.then(operation).catch((error: unknown) => this.#fail('Remote access could not start.', error));
    return this.#queue;
  }

  async #follow(): Promise<void> {
    if (this.#stopped) return;
    const { store, authority, localPort } = this.#options;
    const { enabled, port, username, password, publicAddress } = store.get();
    if (!enabled) {
      await this.#close();
      this.#status = { status: 'off' };
      return;
    }
    const checked = checkRemoteSettings(
      { port: String(port ?? ''), username, password: '', publicAddress },
      { localPort, passwordSaved: password !== undefined },
    );
    if (!checked.ok) {
      await this.#close();
      this.#fail(Object.values(checked.reasons)[0] ?? 'A value is not valid.');
      return;
    }
    const target = checked.values;
    const address = addressOf(target.publicAddress, target.port);
    if (this.#listener?.address === address) return;
    await this.#close();

    let credentials: ServerCredentials;
    try {
      credentials = await authority.serverCredentials(target.publicAddress);
    } catch (error) {
      this.#fail('The certificate could not be created.', error);
      return;
    }
    try {
      const { close } = await openRemoteListener({ port: target.port, credentials });
      this.#listener = { address, close };
      this.#status = { status: 'active', address };
    } catch (error) {
      this.#fail(listenReason(error, target.port), error);
    }
  }

  async #close(): Promise<void> {
    const listener = this.#listener;
    this.#listener = undefined;
    await listener?.close();
  }

  #fail(reason: string, error?: unknown): void {
    this.#status = { status: 'not_active', reason };
    this.#options.onFailure?.(reason, error);
  }
}
