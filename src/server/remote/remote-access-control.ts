import { isIPv6 } from 'node:net';
import type { FastifyInstance } from 'fastify';
import { type CertificateAuthority, type CertificateNotice, type ServerCredentials, UnusableAuthorityError } from './certificate-authority.js';
import type { LoginRegister } from './login-register.js';
import type { RemoteAccessStore } from './remote-access-store.js';
import { openRemoteListener, type RemoteListener } from './remote-listener.js';
import { checkRemoteSettings } from './remote-settings-check.js';

export type RemoteAccessStatus = { status: 'off' } | { status: 'active'; address: string } | { status: 'not_active'; reason: string };

export interface RemoteAccessControlOptions {
  store: RemoteAccessStore;
  authority: Pick<CertificateAuthority, 'serverCredentials' | 'certificateFile' | 'notice' | 'replace'>;
  localPort: number;
  onFailure?: (reason: string, error?: unknown) => void;
  /** Registers the remote application on a new listener. `origin` is its full address. */
  serve?: (app: FastifyInstance, origin: string) => Promise<void>;
  logins?: Pick<LoginRegister, 'endAll'>;
}

interface OpenListener extends RemoteListener {
  port: number;
  address: string;
  publicAddress: string;
  certificateCheck: NodeJS.Timeout;
}

const DEFAULT_HTTPS_PORT = 443;
const OFF_NOT_SAVED = 'The switch could not be saved as off, so remote access starts again with Vexel. Turn it off again.';
const CERTIFICATE_CHECK_MS = 24 * 60 * 60 * 1000;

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

function certificateReason(error: unknown): string {
  if (!(error instanceof UnusableAuthorityError)) return 'The certificate could not be created.';
  if (error.state === 'expired') return 'The certificate has expired. Create a new one.';
  return 'The saved certificate cannot be read. Create a new one.';
}

export class RemoteAccessControl {
  readonly #options: RemoteAccessControlOptions;
  #listener: OpenListener | undefined;
  #status: RemoteAccessStatus = { status: 'off' };
  #stopped = false;
  #turnedOff = false;
  #queue: Promise<void> = Promise.resolve();

  constructor(options: RemoteAccessControlOptions) {
    this.#options = options;
  }

  /** Brings the listener in line with the saved settings. It never rejects. */
  apply(): Promise<void> {
    return this.#enqueue(() => this.#follow());
  }

  endLogins(): void {
    this.#options.logins?.endAll();
  }

  /** Closes remote access at once, and keeps it closed until `turnOn`, whatever is saved. It never rejects. */
  turnOff(): Promise<void> {
    this.#turnedOff = true;
    this.endLogins();
    const closed = this.#close().catch((error: unknown) => this.#options.onFailure?.('The port could not be closed.', error));
    return this.#enqueue(async () => {
      await closed;
      // An operation already running can have opened a listener.
      await this.#switchOff();
    });
  }

  turnOn(): void {
    this.#turnedOff = false;
  }

  /** The status after the operations already asked for. */
  async status(): Promise<RemoteAccessStatus> {
    await this.#queue;
    return this.#status;
  }

  certificateNotice(): Promise<CertificateNotice | undefined> {
    return this.#options.authority.notice();
  }

  certificateFile(): Promise<Buffer> {
    return this.#options.authority.certificateFile();
  }

  async replaceCertificate(): Promise<void> {
    await this.#options.authority.replace();
    await this.#enqueue(() => (this.#listener ? this.#renewCertificate() : this.#follow()));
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
    const { store, authority, localPort, serve } = this.#options;
    const { enabled, port, username, password, publicAddress, publicPort } = store.get();
    if (!enabled || this.#turnedOff) {
      await this.#switchOff();
      if (enabled) this.#status = { status: 'not_active', reason: OFF_NOT_SAVED };
      return;
    }
    const checked = checkRemoteSettings(
      { port: String(port ?? ''), username, password: '', publicAddress, publicPort: String(publicPort ?? '') },
      { localPort, passwordSaved: password !== undefined },
    );
    if (!checked.ok) {
      await this.#close();
      this.#fail(Object.values(checked.reasons)[0] ?? 'A value is not valid.');
      return;
    }
    const target = checked.values;
    const address = addressOf(target.publicAddress, target.publicPort ?? target.port);
    if (this.#listener?.port === target.port && this.#listener.address === address) return;
    await this.#close();

    let credentials: ServerCredentials;
    try {
      credentials = await authority.serverCredentials(target.publicAddress);
    } catch (error) {
      this.#fail(certificateReason(error), error);
      return;
    }
    try {
      const listener = await openRemoteListener({ port: target.port, credentials, serve: serve && ((app) => serve(app, address)) });
      const certificateCheck = setInterval(() => void this.#enqueue(() => this.#renewCertificate()), CERTIFICATE_CHECK_MS);
      certificateCheck.unref();
      this.#listener = { ...listener, port: target.port, address, publicAddress: target.publicAddress, certificateCheck };
      this.#status = { status: 'active', address };
    } catch (error) {
      this.#fail(listenReason(error, target.port), error);
    }
  }

  async #switchOff(): Promise<void> {
    this.endLogins();
    await this.#close();
    this.#status = { status: 'off' };
  }

  async #renewCertificate(): Promise<void> {
    if (!this.#listener) return;
    try {
      this.#listener.useCredentials(await this.#options.authority.serverCredentials(this.#listener.publicAddress));
    } catch (error) {
      this.#options.onFailure?.(certificateReason(error), error);
    }
  }

  async #close(): Promise<void> {
    const listener = this.#listener;
    this.#listener = undefined;
    clearInterval(listener?.certificateCheck);
    await listener?.close();
  }

  #fail(reason: string, error?: unknown): void {
    this.#status = { status: 'not_active', reason };
    this.#options.onFailure?.(reason, error);
  }
}
