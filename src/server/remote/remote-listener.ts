import net from 'node:net';
import type {} from '@fastify/websocket';
import Fastify, { type FastifyInstance, type FastifyReply } from 'fastify';
import type { ServerCredentials } from './certificate-authority.js';
import { refuse, setProtectionHeaders } from './remote-gate.js';

export interface RemoteListenerOptions {
  port: number;
  credentials: ServerCredentials;
  /** Registers what the listener answers. Without it, every request is refused. */
  serve?: (app: FastifyInstance) => Promise<void>;
}

export interface RemoteListener {
  /** The next connections get this certificate; the open ones stay. */
  useCredentials(credentials: ServerCredentials): void;
  close(): Promise<void>;
}

const MAX_CONNECTIONS = 200;
const TIME_LIMIT_MS = 10_000;
const REQUEST_TIME_LIMIT_MS = 30_000;
const PING_INTERVAL_MS = 30_000;
const MIN_TLS_VERSION = 'TLSv1.2';
const LOOPBACK = '127.0.0.1';
const ALL_INTERFACES = '::';
const ALL_IPV4_INTERFACES = '0.0.0.0';
const NO_IPV6 = ['EAFNOSUPPORT', 'EADDRNOTAVAIL'];

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code ?? '';

function assertFree(host: string, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer((socket) => socket.destroy());
    probe.once('error', (error) => (codeOf(error) === 'EADDRINUSE' ? reject(error) : resolve()));
    probe.listen({ host, port }, () => probe.close(() => resolve()));
  });
}

/** Closes the WebSockets that did not answer the previous ping; the result ends the pings. */
function pingWebSockets(app: FastifyInstance): () => void {
  // Absent when `serve` registers no WebSocket route.
  const server = app.websocketServer as FastifyInstance['websocketServer'] | undefined;
  const unanswered = new WeakSet<object>();
  server?.on('connection', (socket) => socket.on('pong', () => unanswered.delete(socket)));
  const timer = setInterval(() => {
    for (const socket of server?.clients ?? []) {
      if (unanswered.has(socket)) {
        socket.terminate();
        continue;
      }
      unanswered.add(socket);
      socket.ping();
    }
  }, PING_INTERVAL_MS);
  return () => clearInterval(timer);
}

async function listen(host: string, { port, credentials, serve }: RemoteListenerOptions): Promise<RemoteListener> {
  const app = Fastify({
    logger: false,
    https: {
      key: credentials.key,
      cert: credentials.cert,
      minVersion: MIN_TLS_VERSION,
      handshakeTimeout: TIME_LIMIT_MS,
      headersTimeout: TIME_LIMIT_MS,
      connectionsCheckingInterval: 1000,
    },
    requestTimeout: REQUEST_TIME_LIMIT_MS,
    // A malformed address never reaches the hooks.
    frameworkErrors: (_error, request, reply) => {
      const answer = reply as unknown as FastifyReply;
      setProtectionHeaders(request, answer.code(403));
      refuse(request, answer, 403);
    },
    clientErrorHandler: (_error, socket) => socket.destroy(),
  });

  const sockets = new Set<net.Socket>();
  let closing = false;
  app.server.maxConnections = MAX_CONNECTIONS;
  app.server.on('connection', (socket: net.Socket) => {
    if (closing) {
      socket.destroy();
      return;
    }
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
  });

  try {
    if (serve) await serve(app);
    else app.addHook('onRequest', async (request, reply) => refuse(request, reply, 403));
    await app.listen({ host, port });
  } catch (error) {
    await app.close();
    throw error;
  }
  // An accept error must not stop the process that hosts the sessions.
  app.server.on('error', () => undefined);
  const stopPings = pingWebSockets(app);

  return {
    useCredentials({ key, cert }) {
      app.server.setSecureContext({ key, cert, minVersion: MIN_TLS_VERSION });
    },
    async close() {
      closing = true;
      stopPings();
      for (const socket of sockets) socket.destroy();
      await app.close();
    },
  };
}

export async function openRemoteListener(options: RemoteListenerOptions): Promise<RemoteListener> {
  if (process.env.AI_CLIENT_REMOTE_HOST === LOOPBACK) return listen(LOOPBACK, options);
  // macOS lets `::` share a port with a program on these addresses.
  for (const host of [ALL_IPV4_INTERFACES, LOOPBACK, '::1']) await assertFree(host, options.port);
  try {
    return await listen(ALL_INTERFACES, options);
  } catch (error) {
    if (!NO_IPV6.includes(codeOf(error))) throw error;
    return listen(ALL_IPV4_INTERFACES, options);
  }
}
