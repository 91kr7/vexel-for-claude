import { readFileSync } from 'node:fs';
import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { LoginBlock } from './login-block.js';
import { LOGIN_MS, type LoginRegister } from './login-register.js';
import type { CredentialCheck } from './password-hash.js';
import { LOGIN_COOKIE, LOGIN_PAGE, loginTokenOf } from './remote-gate.js';

export interface LoginRouteOptions {
  logins: LoginRegister;
  block: LoginBlock;
  credentials: CredentialCheck;
}

const LOGIN_ROUTE = '/api/login';
const LOGOUT_ROUTE = '/api/logout';
const BODY_LIMIT = 4 * 1024;
const COOKIE_ATTRIBUTES = 'Path=/; HttpOnly; Secure; SameSite=Strict';
const PAGE_POLICY =
  "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; manifest-src 'self'; img-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'";

const PAGE_FILES = [
  { path: LOGIN_PAGE, file: 'login.html', type: 'text/html; charset=utf-8' },
  { path: '/login.css', file: 'login.css', type: 'text/css; charset=utf-8' },
  { path: '/login.js', file: 'login.js', type: 'text/javascript; charset=utf-8' },
];

export const LOGIN_OPEN_ROUTES: ReadonlySet<string> = new Set([...PAGE_FILES.map(({ path }) => `GET ${path}`), `POST ${LOGIN_ROUTE}`]);

function parseBody(body: unknown): { username: string; password: string } | undefined {
  if (typeof body !== 'object' || body === null) return undefined;
  const { username, password } = body as Record<string, unknown>;
  return typeof username === 'string' && typeof password === 'string' ? { username, password } : undefined;
}

// Replaces the default handler, so no part of the body can reach the log or the answer.
function answerError(error: FastifyError, _request: FastifyRequest, reply: FastifyReply): void {
  const status = error.statusCode ?? 500;
  if (status < 500) void reply.code(status).send({ error: 'invalid_body' });
  else void reply.code(500).send({ error: 'login_failed' });
}

export function registerLoginRoutes(app: FastifyInstance, { logins, block, credentials }: LoginRouteOptions): void {
  for (const { path, file, type } of PAGE_FILES) {
    const content = readFileSync(new URL(`./login-page/${file}`, import.meta.url), 'utf8');
    app.get(path, async (_request, reply) => reply.type(type).header('Content-Security-Policy', PAGE_POLICY).send(content));
  }

  app.post(LOGIN_ROUTE, { bodyLimit: BODY_LIMIT, errorHandler: answerError }, async (request, reply) => {
    const attempt = parseBody(request.body);
    if (!attempt) return reply.code(400).send({ error: 'invalid_body' });
    const address = request.raw.socket.remoteAddress ?? '';
    if (block.isBlocked(address) || credentials.full) return reply.code(429).send({ error: 'too_many_attempts' });
    // Counted before the check, so parallel attempts cannot pass the limit.
    block.count(address);
    const createLogin = logins.startLogin();
    const token = (await credentials.check(attempt.username, attempt.password)) ? createLogin() : undefined;
    if (token === undefined) return reply.code(401).send({ error: 'wrong_credentials' });
    block.clear(address);
    return reply.code(204).header('Set-Cookie', `${LOGIN_COOKIE}=${token}; Max-Age=${LOGIN_MS / 1000}; ${COOKIE_ATTRIBUTES}`).send();
  });

  app.post(LOGOUT_ROUTE, async (request, reply) => {
    const login = logins.find(loginTokenOf(request));
    if (login) logins.end(login, request.raw.socket);
    return reply
      .code(204)
      .header('Set-Cookie', `${LOGIN_COOKIE}=; Max-Age=0; ${COOKIE_ATTRIBUTES}`)
      .header('Connection', 'close')
      .send();
  });
}
