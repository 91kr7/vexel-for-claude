// Shared helpers for the tests of the remote module. Not imported by application code.
import { X509Certificate } from 'node:crypto';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import type { RemoteSettingsInput } from './remote-settings-check.js';

export const PASSWORD = 'correct horse battery';

export const VALID: RemoteSettingsInput = { port: '8443', username: 'anna', password: PASSWORD, publicAddress: 'vexel.example.com' };

export async function freePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve) => probe.listen(0, '127.0.0.1', resolve));
  const { port } = probe.address() as net.AddressInfo;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

/** A program that uses `port` on 127.0.0.1. */
export async function occupy(port: number): Promise<net.Server> {
  const server = net.createServer((socket) => socket.destroy());
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return server;
}

export const closeServer = (server: net.Server): Promise<void> => new Promise((resolve) => server.close(() => resolve()));

export interface HttpsAnswer {
  status: number;
  body: string;
}

export function httpsRequest(port: number, options: https.RequestOptions = {}, body?: string): Promise<HttpsAnswer> {
  return new Promise((resolve, reject) => {
    const request = https.request({ host: '127.0.0.1', port, path: '/', agent: false, rejectUnauthorized: false, ...options }, (response) => {
      let text = '';
      response.on('data', (chunk) => (text += chunk));
      response.on('end', () => resolve({ status: response.statusCode ?? 0, body: text }));
      response.on('error', reject);
    });
    request.on('error', reject);
    request.end(body);
  });
}

/** Options of a strict client that trusts only the saved certificate file and opens `address`. */
export const trusting = (file: Buffer, address: string): https.RequestOptions => ({
  ca: new X509Certificate(file).toString(),
  rejectUnauthorized: true,
  checkServerIdentity: (_host, certificate) => tls.checkServerIdentity(address, certificate),
});

/** Serial number of the certificate that the listener gives to a new connection. */
export function servedSerial(port: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host: '127.0.0.1', port, rejectUnauthorized: false }, () => {
      resolve(socket.getPeerCertificate().serialNumber);
      socket.destroy();
    });
    socket.once('error', reject);
  });
}

/** `open` when a program accepts connections on `port` of 127.0.0.1, else the error code. */
export function connectState(port: number): Promise<string> {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port });
    socket.once('connect', () => {
      socket.destroy();
      resolve('open');
    });
    socket.once('error', (error: NodeJS.ErrnoException) => resolve(error.code ?? 'error'));
  });
}
