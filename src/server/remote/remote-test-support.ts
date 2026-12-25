// Shared helpers for the tests of the remote module. Not imported by application code.
import { X509Certificate, scryptSync } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import WebSocket from 'ws';
import type { PasswordHash } from './password-hash.js';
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

/** A saved password hash with a low cost, so a test can run many checks. */
export function cheapHash(password: string): PasswordHash {
  const salt = Buffer.alloc(16, 7);
  const cost = { N: 1024, r: 8, p: 1 };
  return { algorithm: 'scrypt', ...cost, salt: salt.toString('base64'), hash: scryptSync(password, salt, 32, cost).toString('base64') };
}

export const LOGIN_COOKIE = '__Host-vexel-login';

export interface RemoteAnswer extends HttpsAnswer {
  headers: IncomingHttpHeaders;
}

export interface RemoteRequest {
  headers?: Record<string, string | string[]>;
  /** JSON body, or the raw text. */
  body?: unknown;
  token?: string;
}

/** One request to the remote port. A method other than GET and HEAD carries the right Origin, unless `headers` set one. */
export function askRemote(port: number, method: string, path: string, { headers = {}, body, token }: RemoteRequest = {}): Promise<RemoteAnswer> {
  const sent: Record<string, string | string[]> = {};
  if (method !== 'GET' && method !== 'HEAD') sent.origin = `https://127.0.0.1:${port}`;
  if (body !== undefined) sent['content-type'] = 'application/json';
  if (token !== undefined) sent.cookie = `${LOGIN_COOKIE}=${token}`;
  Object.assign(sent, headers);
  for (const [name, value] of Object.entries(sent)) if (value === '') delete sent[name];
  return new Promise((resolve, reject) => {
    const request = https.request({ host: '127.0.0.1', port, method, path, headers: sent, agent: false, rejectUnauthorized: false }, (response) => {
      let text = '';
      response.on('data', (chunk) => (text += chunk));
      response.on('end', () => resolve({ status: response.statusCode ?? 0, headers: response.headers, body: text }));
      response.on('error', reject);
    });
    request.on('error', reject);
    request.end(body === undefined || typeof body === 'string' ? body : JSON.stringify(body));
  });
}

export const logIn = (port: number, username: unknown, password: unknown, request: RemoteRequest = {}): Promise<RemoteAnswer> =>
  askRemote(port, 'POST', '/api/login', { body: { username, password }, ...request });

/** The token of the login cookie of an answer. */
export function tokenOf(answer: RemoteAnswer): string {
  const token = answer.headers['set-cookie']?.join('\n').match(/__Host-vexel-login=([^;\n]+)/)?.[1];
  if (token === undefined) throw new Error(`no login cookie in an answer ${answer.status}`);
  return token;
}

/** An open WebSocket on the remote port, or the HTTP status of its refusal. */
export function openRemoteSocket(port: number, path: string, headers: Record<string, string> = {}): Promise<WebSocket | number> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(`wss://127.0.0.1:${port}${path}`, { headers: { origin: `https://127.0.0.1:${port}`, ...headers }, rejectUnauthorized: false });
    socket.once('open', () => resolve(socket));
    socket.once('unexpected-response', (request, response) => {
      resolve(response.statusCode ?? 0);
      request.destroy();
    });
    socket.on('error', reject);
  });
}
