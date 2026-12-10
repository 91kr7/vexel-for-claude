import type { FastifyInstance } from 'fastify';

export const SERVER_SHUTDOWN_PATH = '/api/server/shutdown';

// Windows ends a Node process at once on SIGTERM: a local request lets the server stop as it does on that signal.
export function registerServerShutdownRoute(app: FastifyInstance, shutdown: () => void): void {
  app.post(SERVER_SHUTDOWN_PATH, async (_request, reply) => {
    let done = false;
    const runOnce = () => {
      if (done) return;
      done = true;
      shutdown();
    };
    reply.raw.once('finish', runOnce).once('close', runOnce);
    return reply.code(202).send({ status: 'stopping' });
  });
}
