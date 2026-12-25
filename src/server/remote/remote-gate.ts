import type { IncomingMessage } from 'node:http';
import { isIPv6 } from 'node:net';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { LoginRegister } from './login-register.js';

export interface RemoteGateOptions {
  /** In the form that `checkRemoteSettings` gives. */
  publicAddress: string;
  logins: LoginRegister;
  /** Requests that need no login, as `<method> <path>`. */
  openRoutes: ReadonlySet<string>;
}

export const LOGIN_COOKIE = '__Host-vexel-login';
export const LOGIN_PAGE = '/login';
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const FILES_WITH_HASHED_NAMES = '/assets/';

export function loginTokenOf(request: FastifyRequest): string | undefined {
  const values = (request.headers.cookie ?? '')
    .split(';')
    .map((pair) => pair.trim())
    .filter((pair) => pair.startsWith(`${LOGIN_COOKIE}=`))
    .map((pair) => pair.slice(LOGIN_COOKIE.length + 1));
  const [token] = values;
  return values.length === 1 && token !== undefined && TOKEN.test(token) ? token : undefined;
}

/** The public address as a browser writes it in `Host` and `Origin`. */
export const hostNameOf = (publicAddress: string): string => (isIPv6(publicAddress) ? `[${publicAddress}]` : publicAddress);

function isPortSuffix(text: string): boolean {
  if (text === '') return true;
  // A browser leaves out 443.
  return /^:[1-9]\d{0,4}$/.test(text) && Number(text.slice(1)) <= 65535 && text !== ':443';
}

/** The only value of a header. The parsed headers hide a repeated `Host`. */
function singleHeader({ rawHeaders }: IncomingMessage, name: string): string | undefined {
  const values = rawHeaders.filter((_, index) => index % 2 === 1 && rawHeaders[index - 1]?.toLowerCase() === name);
  return values.length === 1 ? values[0] : undefined;
}

function comesFromOwnPage(request: IncomingMessage, hostName: string): boolean {
  const host = singleHeader(request, 'host');
  if (host === undefined || !host.startsWith(hostName) || !isPortSuffix(host.slice(hostName.length))) return false;
  return singleHeader(request, 'origin') === `https://${host}`;
}

function isUpgrade(request: FastifyRequest): boolean {
  return request.headers.upgrade !== undefined || (request.raw as { upgrade?: boolean | null }).upgrade === true;
}

export function setProtectionHeaders(request: FastifyRequest, reply: FastifyReply): void {
  reply.header('X-Frame-Options', 'DENY').header('X-Content-Type-Options', 'nosniff');
  if (!reply.hasHeader('Content-Security-Policy')) reply.header('Content-Security-Policy', "frame-ancestors 'none'");
  const servedAsset = request.raw.url?.startsWith(FILES_WITH_HASHED_NAMES) && [200, 206, 304].includes(reply.statusCode);
  if (!servedAsset) reply.header('Cache-Control', 'no-store');
}

export function refuse(request: FastifyRequest, reply: FastifyReply, status: 401 | 403): FastifyReply {
  if (isUpgrade(request)) {
    // The HTTP server gives up the socket of an upgrade, so nothing else closes it.
    const socket = request.raw.socket;
    reply.raw.once('finish', () => socket.end(() => socket.destroy()));
    reply.header('Connection', 'close');
  }
  return reply.code(status).send({ error: status === 403 ? 'forbidden' : 'login_required' });
}

export function registerRemoteGate(app: FastifyInstance, { publicAddress, logins, openRoutes }: RemoteGateOptions): void {
  const hostName = hostNameOf(publicAddress);
  app.addHook('onRequest', async (request, reply) => {
    const { method, url, socket } = request.raw;
    const upgrade = isUpgrade(request);
    const readOnly = !upgrade && (method === 'GET' || method === 'HEAD');
    if (!readOnly && !comesFromOwnPage(request.raw, hostName)) return refuse(request, reply, 403);
    if (!upgrade && openRoutes.has(`${method} ${url}`)) return;

    const login = logins.find(loginTokenOf(request));
    if (!login) {
      const pageLoad = !upgrade && method === 'GET' && request.headers.accept?.includes('text/html') === true;
      return pageLoad ? reply.redirect(LOGIN_PAGE) : refuse(request, reply, 401);
    }
    const release = logins.hold(login, socket);
    if (upgrade) socket.once('close', release);
    else reply.raw.once('close', release);
  });
  app.addHook('onSend', async (request, reply) => setProtectionHeaders(request, reply));
}
