import { stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { isAbsoluteFolder, isWindowsDrivePath, windowsFolderForm } from '../folders/windows-folder-form.js';
import type { WslDistributionAccess } from '../wsl/wsl-distribution-access.js';
import {
  isDistributionEnvironment,
  isLinuxAbsolutePath,
  linuxFolderForm,
  WINDOWS_ENVIRONMENT,
  wslLocationOf,
} from '../wsl/wsl-path.js';
import { NAME_MAX_LENGTH, nameLength, type SessionNameStore } from './session-name-store.js';
import type { SessionRegistry } from './session-registry.js';
import type { SessionStateTracker } from './session-state-tracker.js';

interface StartSessionBody {
  path?: unknown;
  name?: unknown;
  environment?: unknown;
}

export interface StartSessionDependencies {
  registry: Pick<SessionRegistry, 'start'>;
  tracker: Pick<SessionStateTracker, 'claudeSessionId'>;
  names: Pick<SessionNameStore, 'set'>;
  /** Set on a Windows backend: a session can start in a WSL distribution. */
  wsl?: Pick<WslDistributionAccess, 'isFolder'>;
}

type Target = { environment?: string; folder: string } | { error: 'invalid_path' | 'invalid_environment' };

function targetOf(path: unknown, environment: unknown, wsl: boolean): Target {
  if (typeof path !== 'string') return { error: 'invalid_path' };
  if (!wsl || environment === undefined || environment === WINDOWS_ENVIRONMENT) {
    const location = wsl ? wslLocationOf(path) : undefined;
    if (location !== undefined) return { environment: location.distribution, folder: location.linuxPath };
    return isAbsoluteFolder(path) ? { folder: path } : { error: 'invalid_path' };
  }
  if (typeof environment !== 'string' || !isDistributionEnvironment(environment)) return { error: 'invalid_environment' };
  return isLinuxAbsolutePath(path) ? { environment, folder: linuxFolderForm(path) } : { error: 'invalid_path' };
}

export function registerStartSessionRoute(app: FastifyInstance, deps: StartSessionDependencies): void {
  app.post<{ Body: StartSessionBody | null }>('/api/sessions', async (request, reply) => {
    const target = targetOf(request.body?.path, request.body?.environment, deps.wsl !== undefined);
    if ('error' in target) {
      return reply.code(400).send({ error: target.error });
    }
    const name = request.body?.name;
    if (name !== undefined && typeof name !== 'string') {
      return reply.code(400).send({ error: 'invalid_name' });
    }
    const trimmedName = name?.trim() ?? '';
    if (nameLength(trimmedName) > NAME_MAX_LENGTH) {
      return reply.code(400).send({ error: 'name_too_long' });
    }
    const { environment } = target;
    let folder = target.folder;
    let isFolder: boolean;
    if (environment !== undefined && deps.wsl !== undefined) {
      isFolder = await deps.wsl.isFolder(environment, folder);
    } else {
      folder = isWindowsDrivePath(folder) ? await windowsFolderForm(folder) : resolve(folder);
      isFolder = await stat(folder).then((stats) => stats.isDirectory(), () => false);
    }
    if (!isFolder) {
      return reply.code(404).send({ error: 'folder_not_found' });
    }
    const session = environment === undefined ? deps.registry.start(folder) : deps.registry.start(folder, undefined, environment);
    if (trimmedName !== '') {
      await deps.names.set(deps.tracker.claudeSessionId(session.id) ?? session.id, trimmedName);
    }
    return reply.code(201).send({ id: session.id });
  });
}
