// Tests of plan-remote_access, batches remote-access-settings and certificate: CertificateAuthority spec.
import { X509Certificate as NodeCertificate, createPrivateKey } from 'node:crypto';
import { readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import type net from 'node:net';
import path from 'node:path';
import tls from 'node:tls';
import 'reflect-metadata';
import {
  BasicConstraintsExtension,
  ExtendedKeyUsage,
  ExtendedKeyUsageExtension,
  KeyUsageFlags,
  KeyUsagesExtension,
  SubjectAlternativeNameExtension,
  X509Certificate,
} from '@peculiar/x509';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { tempDir } from '../test-support.js';
import { CertificateAuthority, type ServerCredentials, UnusableAuthorityError } from './certificate-authority.js';
import { PrivateFiles } from './private-files.js';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 25, 12);
const ADDRESS = 'vexel.example.com';

let dataDir: string;
let files: PrivateFiles;

beforeEach(async () => {
  dataDir = await tempDir('ai-client-authority-');
  files = new PrivateFiles(dataDir);
});

afterEach(() => rm(dataDir, { recursive: true, force: true }));

const fileOf = (name: string) => path.join(dataDir, 'remote-access', name);
const authorityAt = (time = NOW) => new CertificateAuthority({ files, now: () => time });
const authorityPem = () => readFile(fileOf('authority.pem'), 'utf8');
const certificateIn = (pem: string) => pem.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/)?.[0] ?? '';
const daysOf = (certificate: X509Certificate) => (certificate.notAfter.getTime() - certificate.notBefore.getTime()) / DAY;

/** A TLS client that trusts only `ca` connects and checks the certificate for `address`. */
async function connectTrusting(ca: string, credentials: ServerCredentials, address: string): Promise<void> {
  const server = tls.createServer(credentials, (socket) => socket.end());
  server.on('tlsClientError', () => undefined);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await new Promise<void>((resolve, reject) => {
      const socket = tls.connect(
        { host: '127.0.0.1', port: (server.address() as net.AddressInfo).port, ca, checkServerIdentity: (_host, cert) => tls.checkServerIdentity(address, cert) },
        () => {
          socket.destroy();
          resolve();
        },
      );
      socket.once('error', reject);
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe('CertificateAuthority', () => {
  it('creates an authority "Vexel for Claude" for 10 years, limited to server certificates', async () => {
    await authorityAt().serverCredentials(ADDRESS);
    const certificate = new X509Certificate(certificateIn(await authorityPem()));
    expect(certificate.subjectName.getField('CN')).toEqual(['Vexel for Claude']);
    expect(await certificate.isSelfSigned()).toBe(true);
    expect(certificate.notBefore.getTime()).toBe(NOW - DAY);
    expect(certificate.notAfter.getUTCFullYear()).toBe(2036);
    expect(certificate.getExtension(BasicConstraintsExtension)).toMatchObject({ ca: true, pathLength: 0, critical: true });
    expect(certificate.getExtension(KeyUsagesExtension)?.usages).toBe(KeyUsageFlags.keyCertSign);
    expect(certificate.getExtension(ExtendedKeyUsageExtension)?.usages).toEqual([ExtendedKeyUsage.serverAuth]);
  });

  it('issues a server certificate for 397 days, for server authentication only', async () => {
    const certificate = new X509Certificate((await authorityAt().serverCredentials(ADDRESS)).cert);
    expect(certificate.notBefore.getTime()).toBe(NOW - DAY);
    expect(daysOf(certificate)).toBeGreaterThan(395);
    expect(daysOf(certificate)).toBeLessThanOrEqual(397);
    expect(certificate.getExtension(BasicConstraintsExtension)?.ca ?? false).toBe(false);
    expect(certificate.getExtension(KeyUsagesExtension)?.usages).toBe(KeyUsageFlags.digitalSignature);
    expect(certificate.getExtension(ExtendedKeyUsageExtension)?.usages).toEqual([ExtendedKeyUsage.serverAuth]);
  });

  it.each([
    [ADDRESS, 'dns'],
    ['203.0.113.7', 'ip'],
    ['2001:db8::1', 'ip'],
  ])('names only %s, as a %s entry, and a client that trusts only the authority accepts it', async (address, type) => {
    const credentials = await authorityAt(Date.now()).serverCredentials(address);
    const names = new X509Certificate(credentials.cert).getExtension(SubjectAlternativeNameExtension)?.names.items ?? [];
    expect(names.map((name) => name.type)).toEqual([type]);
    const ca = certificateIn(await authorityPem());
    await connectTrusting(ca, credentials, address);
    await expect(connectTrusting(ca, credentials, 'other.example.com')).rejects.toThrow();
  });

  it('uses ECDSA P-256 keys and SHA-256 signatures', async () => {
    const credentials = await authorityAt().serverCredentials(ADDRESS);
    for (const pem of [certificateIn(await authorityPem()), credentials.cert]) {
      expect(new NodeCertificate(pem).publicKey.asymmetricKeyDetails?.namedCurve).toBe('prime256v1');
      expect(new X509Certificate(pem).signatureAlgorithm).toMatchObject({ name: 'ECDSA', hash: { name: 'SHA-256' } });
    }
    expect(new NodeCertificate(credentials.cert).checkPrivateKey(createPrivateKey(credentials.key))).toBe(true);
  });

  // plan-remote_access/REQ-16, REQ-18: decision "Files"
  it('saves both files with mode 600', async () => {
    await authorityAt().serverCredentials(ADDRESS);
    expect((await readdir(path.join(dataDir, 'remote-access'))).sort()).toEqual(['authority.pem', 'server.pem']);
    for (const name of ['authority.pem', 'server.pem']) {
      expect((await stat(fileOf(name))).mode & 0o777).toBe(0o600);
      expect(await readFile(fileOf(name), 'utf8')).toMatch(/PRIVATE KEY/);
    }
  });

  it('uses the saved server certificate again until fewer than 30 days remain', async () => {
    const first = await authorityAt().serverCredentials(ADDRESS);
    const authority = await authorityPem();
    const end = new X509Certificate(first.cert).notAfter.getTime();
    expect(await authorityAt(end - 31 * DAY).serverCredentials(ADDRESS)).toEqual(first);
    const renewed = await authorityAt(end - 29 * DAY).serverCredentials(ADDRESS);
    expect(renewed.cert).not.toBe(first.cert);
    expect(new X509Certificate(renewed.cert).notAfter.getTime()).toBeGreaterThan(end);
    expect(await authorityPem()).toBe(authority);
  });

  it('issues a new server certificate for another address, with the same authority', async () => {
    const first = await authorityAt().serverCredentials(ADDRESS);
    const authority = await authorityPem();
    const second = await authorityAt().serverCredentials('203.0.113.7');
    expect(second.cert).not.toBe(first.cert);
    expect(await authorityPem()).toBe(authority);
    expect(await authorityAt().serverCredentials('203.0.113.7')).toEqual(second);
  });

  it('issues a new server certificate when the saved one is missing, broken or signed by another authority', async () => {
    const first = await authorityAt().serverCredentials(ADDRESS);
    await rm(fileOf('server.pem'));
    const second = await authorityAt().serverCredentials(ADDRESS);
    expect(second.cert).not.toBe(first.cert);
    await writeFile(fileOf('server.pem'), 'broken');
    const third = await authorityAt().serverCredentials(ADDRESS);
    expect(third.cert).not.toBe(second.cert);
    await rm(fileOf('authority.pem'));
    const fourth = await authorityAt().serverCredentials(ADDRESS);
    expect(fourth.cert).not.toBe(third.cert);
    expect(new NodeCertificate(fourth.cert).verify(new NodeCertificate(certificateIn(await authorityPem())).publicKey)).toBe(true);
  });

  it('never gives a server certificate that outlives the authority', async () => {
    await authorityAt().serverCredentials(ADDRESS);
    const end = new X509Certificate(certificateIn(await authorityPem())).notAfter.getTime();
    const late = new X509Certificate((await authorityAt(end - 100 * DAY).serverCredentials(ADDRESS)).cert);
    expect(late.notAfter.getTime()).toBe(end);
  });

  it('rejects an expired or broken authority and never replaces it', async () => {
    await authorityAt().serverCredentials(ADDRESS);
    const authority = await authorityPem();
    const end = new X509Certificate(certificateIn(authority)).notAfter.getTime();
    await expect(authorityAt(end + DAY).serverCredentials(ADDRESS)).rejects.toThrow();
    expect(await authorityPem()).toBe(authority);
    await writeFile(fileOf('authority.pem'), 'broken');
    await expect(authorityAt().serverCredentials(ADDRESS)).rejects.toThrow();
    expect(await authorityPem()).toBe('broken');
  });

  it('rejects when a file cannot be written', async () => {
    vi.spyOn(files, 'write').mockRejectedValue(new Error('disk full'));
    await expect(authorityAt().serverCredentials(ADDRESS)).rejects.toThrow();
  });
});

describe('CertificateAuthority: the file, the notice and the replacement', () => {
  const endOfAuthority = async () => new NodeCertificate(await authorityPem()).validToDate.getTime();
  const keyIn = (pem: string) => pem.match(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/)?.[0] ?? '';

  // plan-remote_access/REQ-20, REQ-21
  it('gives one DER certificate, the one of the authority, with no key', async () => {
    const file = await authorityAt().certificateFile();
    const certificate = new NodeCertificate(file);
    expect(certificate.raw.equals(file), 'nothing follows the certificate').toBe(true);
    const pem = await authorityPem();
    expect(certificate.fingerprint256).toBe(new NodeCertificate(pem).fingerprint256);
    const secret = Buffer.from(createPrivateKey(pem).export({ format: 'jwk' }).d ?? '', 'base64url');
    expect(secret).toHaveLength(32);
    expect(file.includes(secret)).toBe(false);
    expect(file.toString('latin1')).not.toContain('PRIVATE');
  });

  // plan-remote_access/REQ-24, REQ-25
  it('gives the same file after an address change and a renewal', async () => {
    const file = await authorityAt().certificateFile();
    await authorityAt().serverCredentials(ADDRESS);
    await authorityAt().serverCredentials('203.0.113.7');
    await authorityAt(NOW + 390 * DAY).serverCredentials('203.0.113.7');
    expect((await authorityAt(NOW + 390 * DAY).certificateFile()).equals(file)).toBe(true);
  });

  it('creates one authority for calls at the same moment', async () => {
    const authority = authorityAt();
    const [first, credentials, second] = await Promise.all([authority.certificateFile(), authority.serverCredentials(ADDRESS), authority.certificateFile()]);
    expect(second.equals(first)).toBe(true);
    expect(new NodeCertificate(credentials.cert).verify(new NodeCertificate(first).publicKey)).toBe(true);
  });

  // plan-remote_access/REQ-25: decision "End of the authority"
  it('tells the end of the authority only with fewer than 30 days left', async () => {
    expect(await authorityAt().notice(), 'no authority yet').toBeUndefined();
    await authorityAt().certificateFile();
    const end = await endOfAuthority();
    expect(await authorityAt().notice()).toBeUndefined();
    expect(await authorityAt(end - 30 * DAY).notice()).toBeUndefined();
    expect(await authorityAt(end - 30 * DAY + 1000).notice()).toBe('ending');
    expect(await authorityAt(end - 1000).notice()).toBe('ending');
    expect(await authorityAt(end + 1000).notice()).toBe('expired');
  });

  it('tells an unreadable authority: broken, not complete, with the key of another one, or a read error', async () => {
    await authorityAt().certificateFile();
    const pem = await authorityPem();
    await rm(fileOf('authority.pem'));
    await authorityAt().certificateFile();
    const other = await authorityPem();
    for (const content of ['broken', '', certificateIn(pem), keyIn(pem), `${certificateIn(pem)}\n${keyIn(other)}\n`]) {
      await writeFile(fileOf('authority.pem'), content);
      expect(await authorityAt().notice(), content.slice(0, 40)).toBe('unreadable');
    }
    await writeFile(fileOf('authority.pem'), pem);
    expect(await authorityAt().notice()).toBeUndefined();
    vi.spyOn(files, 'read').mockRejectedValue(Object.assign(new Error('denied'), { code: 'EACCES' }));
    expect(await authorityAt().notice()).toBe('unreadable');
  });

  it('rejects with the state of an authority that cannot be used', async () => {
    await authorityAt().certificateFile();
    const late = authorityAt((await endOfAuthority()) + DAY);
    for (const call of [late.certificateFile(), late.serverCredentials(ADDRESS)]) {
      const error = await call.catch((reason: unknown) => reason);
      expect(error).toBeInstanceOf(UnusableAuthorityError);
      expect(error).toMatchObject({ state: 'expired' });
    }
    await writeFile(fileOf('authority.pem'), 'broken');
    for (const call of [authorityAt().certificateFile(), authorityAt().serverCredentials(ADDRESS)]) {
      const error = await call.catch((reason: unknown) => reason);
      expect(error).toBeInstanceOf(UnusableAuthorityError);
      expect(error).toMatchObject({ state: 'unreadable' });
    }
  });

  it('uses again a server certificate that ends with the authority', async () => {
    await authorityAt().certificateFile();
    const near = (await endOfAuthority()) - 20 * DAY;
    const first = await authorityAt(near).serverCredentials(ADDRESS);
    expect(await authorityAt(near + DAY).serverCredentials(ADDRESS)).toEqual(first);
  });

  it('replace() changes nothing while there is no notice', async () => {
    await authorityAt().replace();
    expect(await readdir(dataDir, { recursive: true })).not.toContain(path.join('remote-access', 'authority.pem'));
    await authorityAt().certificateFile();
    const pem = await authorityPem();
    await authorityAt().replace();
    expect(await authorityPem()).toBe(pem);
  });

  // plan-remote_access/REQ-25
  it.each(['ending', 'expired', 'unreadable'] as const)('replace() creates a new authority for 10 years when the old one is %s', async (state) => {
    const old = await authorityAt().serverCredentials(ADDRESS);
    const pem = await authorityPem();
    const time = { ending: (await endOfAuthority()) - 10 * DAY, expired: (await endOfAuthority()) + DAY, unreadable: NOW }[state];
    if (state === 'unreadable') await writeFile(fileOf('authority.pem'), 'broken');
    const authority = authorityAt(time);
    expect(await authority.notice()).toBe(state);
    await authority.replace();
    expect(await authorityPem()).not.toBe(pem);
    expect(await authority.notice()).toBeUndefined();
    const created = new NodeCertificate(await authority.certificateFile());
    expect((created.validToDate.getTime() - time) / DAY).toBeGreaterThan(3640);
    const issued = await authority.serverCredentials(ADDRESS);
    expect(issued.cert).not.toBe(old.cert);
    expect(new NodeCertificate(issued.cert).verify(created.publicKey)).toBe(true);
    expect((await stat(fileOf('authority.pem'))).mode & 0o777).toBe(0o600);
  });

  it('two replace() calls at the same moment create one authority', async () => {
    await authorityAt().certificateFile();
    await writeFile(fileOf('authority.pem'), 'broken');
    const write = vi.spyOn(files, 'write');
    const authority = authorityAt();
    await Promise.all([authority.replace(), authority.replace()]);
    expect(write.mock.calls.filter(([name]) => name === 'authority.pem')).toHaveLength(1);
  });
});
