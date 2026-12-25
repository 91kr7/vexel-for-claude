import { createPrivateKey, webcrypto, X509Certificate } from 'node:crypto';
import { isIP } from 'node:net';
import type { PrivateFiles } from './private-files.js';

export interface ServerCredentials {
  key: string;
  cert: string;
}

export interface CertificateAuthorityOptions {
  files: PrivateFiles;
  now?: () => number;
}

const AUTHORITY_FILE = 'authority.pem';
const SERVER_FILE = 'server.pem';
const AUTHORITY_NAME = 'Vexel for Claude';
const KEY_ALGORITHM = { name: 'ECDSA', namedCurve: 'P-256' };
const SIGNING_ALGORITHM = { name: 'ECDSA', hash: 'SHA-256' };
const DAY_MS = 24 * 60 * 60 * 1000;
const AUTHORITY_YEARS = 10;
const SERVER_DAYS = 397;
const RENEWAL_DAYS = 30;
const PEM_BLOCK = /-----BEGIN ([A-Z ]+)-----[\s\S]+?-----END \1-----/g;

// Loaded only when a certificate is made; the package needs the Reflect polyfill first.
async function loadX509() {
  await import('reflect-metadata');
  return import('@peculiar/x509');
}

function parseCredentials(text: string): ServerCredentials {
  const blocks = new Map(Array.from(text.matchAll(PEM_BLOCK), ([block, label]) => [label, block]));
  const key = blocks.get('PRIVATE KEY');
  const cert = blocks.get('CERTIFICATE');
  if (key === undefined || cert === undefined) throw new Error('The certificate file is not complete');
  if (!new X509Certificate(cert).checkPrivateKey(createPrivateKey(key))) throw new Error('The key does not match the certificate');
  return { key, cert };
}

async function exportKey(key: webcrypto.CryptoKey): Promise<string> {
  const der = Buffer.from(await webcrypto.subtle.exportKey('pkcs8', key));
  return createPrivateKey({ key: der, format: 'der', type: 'pkcs8' }).export({ format: 'pem', type: 'pkcs8' }).toString().trim();
}

function importSigningKey(pem: string): Promise<webcrypto.CryptoKey> {
  const der = createPrivateKey(pem).export({ format: 'der', type: 'pkcs8' });
  return webcrypto.subtle.importKey('pkcs8', der, KEY_ALGORITHM, false, ['sign']);
}

function generateKeys(): Promise<webcrypto.CryptoKeyPair> {
  return webcrypto.subtle.generateKey(KEY_ALGORITHM, true, ['sign', 'verify']);
}

const startOf = (certificate: X509Certificate) => Date.parse(certificate.validFrom);
const endOf = (certificate: X509Certificate) => Date.parse(certificate.validTo);

export class CertificateAuthority {
  readonly #files: PrivateFiles;
  readonly #now: () => number;

  constructor({ files, now = Date.now }: CertificateAuthorityOptions) {
    this.#files = files;
    this.#now = now;
  }

  async serverCredentials(publicAddress: string): Promise<ServerCredentials> {
    const authority = await this.#authority();
    const saved = await this.#savedServerCredentials();
    if (saved && this.#isUsable(new X509Certificate(saved.cert), new X509Certificate(authority.cert), publicAddress)) return saved;
    const issued = await this.#issue(authority, publicAddress);
    await this.#save(SERVER_FILE, issued);
    return issued;
  }

  async #authority(): Promise<ServerCredentials> {
    const text = await this.#files.read(AUTHORITY_FILE);
    if (text === undefined) {
      const created = await this.#createAuthority();
      await this.#save(AUTHORITY_FILE, created);
      return created;
    }
    // Never replaced here: the iPhone trusts this one.
    const saved = parseCredentials(text);
    if (endOf(new X509Certificate(saved.cert)) <= this.#now()) throw new Error('The certificate authority has expired');
    return saved;
  }

  async #savedServerCredentials(): Promise<ServerCredentials | undefined> {
    try {
      const text = await this.#files.read(SERVER_FILE);
      return text === undefined ? undefined : parseCredentials(text);
    } catch {
      return undefined;
    }
  }

  #isUsable(server: X509Certificate, authority: X509Certificate, publicAddress: string): boolean {
    const matches =
      isIP(publicAddress) === 0 ? server.checkHost(publicAddress, { subject: 'never', wildcards: false }) : server.checkIP(publicAddress);
    return (
      matches !== undefined &&
      server.checkIssued(authority) &&
      server.verify(authority.publicKey) &&
      startOf(server) <= this.#now() &&
      endOf(server) - this.#now() >= RENEWAL_DAYS * DAY_MS
    );
  }

  async #createAuthority(): Promise<ServerCredentials> {
    const x509 = await loadX509();
    const keys = await generateKeys();
    const notBefore = new Date(this.#now() - DAY_MS);
    const notAfter = new Date(notBefore);
    notAfter.setUTCFullYear(notAfter.getUTCFullYear() + AUTHORITY_YEARS);
    const certificate = await x509.X509CertificateGenerator.createSelfSigned({
      name: [{ CN: [AUTHORITY_NAME] }],
      keys,
      notBefore,
      notAfter,
      signingAlgorithm: SIGNING_ALGORITHM,
      extensions: [
        new x509.BasicConstraintsExtension(true, 0, true),
        new x509.KeyUsagesExtension(x509.KeyUsageFlags.keyCertSign, true),
        new x509.ExtendedKeyUsageExtension([x509.ExtendedKeyUsage.serverAuth]),
        await x509.SubjectKeyIdentifierExtension.create(keys.publicKey),
      ],
    });
    return { key: await exportKey(keys.privateKey), cert: certificate.toString('pem') };
  }

  async #issue(authority: ServerCredentials, publicAddress: string): Promise<ServerCredentials> {
    const x509 = await loadX509();
    const keys = await generateKeys();
    const issuer = new x509.X509Certificate(authority.cert);
    const start = this.#now() - DAY_MS;
    const certificate = await x509.X509CertificateGenerator.create({
      subject: [{ CN: [`${AUTHORITY_NAME} server`] }],
      issuer: issuer.subjectName,
      publicKey: keys.publicKey,
      signingKey: await importSigningKey(authority.key),
      notBefore: new Date(start),
      notAfter: new Date(Math.min(start + SERVER_DAYS * DAY_MS, issuer.notAfter.getTime())),
      signingAlgorithm: SIGNING_ALGORITHM,
      extensions: [
        new x509.BasicConstraintsExtension(false, undefined, true),
        new x509.KeyUsagesExtension(x509.KeyUsageFlags.digitalSignature, true),
        new x509.ExtendedKeyUsageExtension([x509.ExtendedKeyUsage.serverAuth]),
        new x509.SubjectAlternativeNameExtension([{ type: isIP(publicAddress) === 0 ? 'dns' : 'ip', value: publicAddress }]),
        await x509.SubjectKeyIdentifierExtension.create(keys.publicKey),
        await x509.AuthorityKeyIdentifierExtension.create(issuer.publicKey),
      ],
    });
    return { key: await exportKey(keys.privateKey), cert: certificate.toString('pem') };
  }

  #save(name: string, { key, cert }: ServerCredentials): Promise<void> {
    return this.#files.write(name, `${cert.trim()}\n${key}\n`);
  }
}
