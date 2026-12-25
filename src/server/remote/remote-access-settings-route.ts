import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { UnusableAuthorityError } from './certificate-authority.js';
import { hashPassword } from './password-hash.js';
import type { RemoteAccessControl } from './remote-access-control.js';
import type { RemoteAccessStore } from './remote-access-store.js';
import { checkRemoteSettings, type RemoteField, type RemoteSettingsInput } from './remote-settings-check.js';

export interface RemoteAccessSettingsRouteOptions {
  store: RemoteAccessStore;
  control: RemoteAccessControl;
  localPort: number;
}

const ROUTE = '/api/remote-access/settings';
const CERTIFICATE_ROUTE = '/api/remote-access/certificate';
const CERTIFICATE_FILE_NAME = 'vexel-for-claude.cer';
const BODY_LIMIT = 16 * 1024;

function parseBody(body: unknown): { enabled: boolean } | RemoteSettingsInput | undefined {
  if (typeof body !== 'object' || body === null) return undefined;
  const { enabled, port, username, password, publicAddress, publicPort } = body as Record<string, unknown>;
  if (enabled !== undefined) return typeof enabled === 'boolean' && Object.keys(body).length === 1 ? { enabled } : undefined;
  if (typeof port !== 'string' || typeof username !== 'string') return undefined;
  if (typeof password !== 'string' || typeof publicAddress !== 'string') return undefined;
  if (publicPort !== undefined && typeof publicPort !== 'string') return undefined;
  return { port, username, password, publicAddress, publicPort };
}

// Replaces the default handler, so no part of the body can reach the log or the answer.
function answerError(error: FastifyError, request: FastifyRequest, reply: FastifyReply): void {
  if (error.statusCode !== undefined && error.statusCode < 500) {
    void reply.code(error.statusCode).send({ error: 'invalid_body' });
    return;
  }
  request.log.error({ code: error.code }, 'The remote access settings could not be saved');
  void reply.code(500).send({ error: 'save_failed' });
}

function answerCertificateError(error: FastifyError, request: FastifyRequest, reply: FastifyReply): void {
  if (error instanceof UnusableAuthorityError) {
    void reply.code(409).send({ error: 'certificate_unusable' });
    return;
  }
  request.log.error({ code: error.code }, 'The certificate of remote access could not be created');
  void reply.code(500).send({ error: 'certificate_failed' });
}

export function registerRemoteAccessSettingsRoutes(app: FastifyInstance, options: RemoteAccessSettingsRouteOptions): void {
  const { store, control, localPort } = options;

  const savedInput = (): RemoteSettingsInput => {
    const { port, username, publicAddress, publicPort } = store.get();
    return { port: String(port ?? ''), username, password: '', publicAddress, publicPort: String(publicPort ?? '') };
  };
  const check = (input: RemoteSettingsInput) =>
    checkRemoteSettings(input, { localPort, passwordSaved: store.get().password !== undefined });

  const view = async () => {
    const status = await control.status();
    const certificateNotice = await control.certificateNotice();
    const { enabled, port, username, password, publicAddress, publicPort } = store.get();
    const missing: RemoteField[] = [];
    if (port === undefined) missing.push('port');
    if (username === '') missing.push('username');
    if (password === undefined) missing.push('password');
    if (publicAddress === '') missing.push('publicAddress');
    return {
      enabled,
      port: port ?? null,
      username,
      passwordSet: password !== undefined,
      publicAddress,
      publicPort: publicPort ?? null,
      missing,
      ...status,
      certificateNotice,
    };
  };

  app.get(ROUTE, async () => view());

  app.get(CERTIFICATE_ROUTE, { errorHandler: answerCertificateError }, async (_request, reply) => {
    const file = await control.certificateFile();
    return reply
      .type('application/x-x509-ca-cert')
      .header('Content-Disposition', `attachment; filename="${CERTIFICATE_FILE_NAME}"`)
      .header('Cache-Control', 'no-store')
      .send(file);
  });

  app.post(CERTIFICATE_ROUTE, { errorHandler: answerCertificateError }, async () => {
    await control.replaceCertificate();
    return view();
  });

  app.put(ROUTE, { bodyLimit: BODY_LIMIT, errorHandler: answerError }, async (request, reply) => {
    const change = parseBody(request.body);
    if (!change) return reply.code(400).send({ error: 'invalid_body' });
    if ('enabled' in change) {
      if (change.enabled) {
        const checked = check(savedInput());
        if (!checked.ok) return reply.code(422).send({ error: 'invalid_values', reasons: checked.reasons });
        control.turnOn();
        await store.save({ enabled: true });
      } else {
        // Not awaited: a slow or failed write must not keep a client connected.
        void control.turnOff();
        try {
          await store.save({ enabled: false });
        } finally {
          await control.apply();
        }
        return view();
      }
    } else {
      const checked = check(change);
      if (!checked.ok) return reply.code(422).send({ error: 'invalid_values', reasons: checked.reasons });
      const { password, ...values } = checked.values;
      const previous = await store.save(password === undefined ? values : { ...values, password: await hashPassword(password) });
      if (password !== undefined || values.username !== previous.username) control.endLogins();
    }
    await control.apply();
    return view();
  });
}
