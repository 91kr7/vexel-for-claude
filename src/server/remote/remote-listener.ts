import net from 'node:net';
import Fastify, { type FastifyReply } from 'fastify';
import type { ServerCredentials } from './certificate-authority.js';

export interface RemoteListenerOptions {
  port: number;
  credentials: ServerCredentials;
}

export interface RemoteListener {
  /** The next connections get this certificate; the open ones stay. */
  useCredentials(credentials: ServerCredentials): void;
  close(): Promise<void>;
}

const MAX_CONNECTIONS = 200;
const TIME_LIMIT_MS = 10_000;
const MIN_TLS_VERSION = 'TLSv1.2';
const LOOPBACK = '127.0.0.1';
const ALL_INTERFACES = '::';
const ALL_IPV4_INTERFACES = '0.0.0.0';
const NO_IPV6 = ['EAFNOSUPPORT', 'EADDRNOTAVAIL'];

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code ?? '';

function refuse(reply: Pick<FastifyReply, 'code'>): FastifyReply {
  return reply.code(403).send({ error: 'forbidden' });
}

function assertFree(host: string, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer((socket) => socket.destroy());
    probe.once('error', (error) => (codeOf(error) === 'EADDRINUSE' ? reject(error) : resolve()));
    probe.listen({ host, port }, () => probe.close(() => resolve()));
  });
}

async function listen(host: string, { port, credentials }: RemoteListenerOptions): Promise<RemoteListener> {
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
    // A malformed address never reaches the hooks.
    frameworkErrors: (_error, _request, reply) => refuse(reply as unknown as FastifyReply),
  });
  app.addHook('onRequest', async (_request, reply) => refuse(reply));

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
    await app.listen({ host, port });
  } catch (error) {
    await app.close();
    throw error;
  }
  // An accept error must not stop the process that hosts the sessions.
  app.server.on('error', () => undefined);

  return {
    useCredentials({ key, cert }) {
      app.server.setSecureContext({ key, cert, minVersion: MIN_TLS_VERSION });
    },
    async close() {
      closing = true;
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
