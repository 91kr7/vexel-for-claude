import type { FastifyInstance } from 'fastify';
import { registerAccessKindRoute } from './access-kind-route.js';
import { INSTALL_OPEN_ROUTES, registerInstallRoutes } from './install-information.js';
import type { LoginBlock } from './login-block.js';
import type { LoginRegister } from './login-register.js';
import { LOGIN_OPEN_ROUTES, registerLoginRoutes } from './login-route.js';
import type { CredentialCheck } from './password-hash.js';
import { registerRemoteGate } from './remote-gate.js';

export interface RemoteApplicationOptions {
  publicAddress: string;
  logins: LoginRegister;
  block: LoginBlock;
  credentials: CredentialCheck;
  registerRoutes: (app: FastifyInstance) => Promise<void>;
}

export async function registerRemoteApplication(app: FastifyInstance, options: RemoteApplicationOptions): Promise<void> {
  const { publicAddress, logins, block, credentials, registerRoutes } = options;
  // First, so it covers every route and runs before every other hook.
  registerRemoteGate(app, { publicAddress, logins, openRoutes: new Set([...LOGIN_OPEN_ROUTES, ...INSTALL_OPEN_ROUTES]) });
  await registerRoutes(app);
  registerLoginRoutes(app, { logins, block, credentials });
  registerInstallRoutes(app);
  registerAccessKindRoute(app, 'remote');
}
