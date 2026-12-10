import { readdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, posix, resolve } from 'node:path';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { type WslDistributionAccess, wslWindowsPath } from '../wsl/wsl-distribution-access.js';
import {
  isDistributionEnvironment,
  isLinuxAbsolutePath,
  linuxFolderForm,
  WINDOWS_ENVIRONMENT,
  wslLocationOf,
} from '../wsl/wsl-path.js';
import { isAbsoluteFolder, isWindowsDrivePath, windowsFolderForm } from './windows-folder-form.js';

export interface FolderRouteOptions {
  /** Set on a Windows backend: the folders of a WSL distribution can be listed. */
  wsl?: Pick<WslDistributionAccess, 'home' | 'run'>;
}

const LIST_FOLDERS_SCRIPT =
  'cd "$1" || exit 2; for f in * .*; do [ "$f" = . ] || [ "$f" = .. ] || { [ -d "$f" ] && [ ! -L "$f" ] && printf "%s\\n" "$f"; }; done; exit 0';

// \\wsl.localhost refuses some mounts, such as the Windows drives under /mnt: the distribution lists them.
async function distributionSubfoldersOf(wsl: Pick<WslDistributionAccess, 'run'>, distribution: string, path: string): Promise<string[]> {
  try {
    return await subfoldersOf(`${wslWindowsPath(distribution, path)}\\`);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'EPERM' && code !== 'EACCES') throw error;
    const { stdout, exitCode } = await wsl.run(distribution, ['sh', '-c', LIST_FOLDERS_SCRIPT, 'sh', path]);
    if (exitCode !== 0) throw error;
    return stdout
      .split('\n')
      .filter((name) => name !== '')
      .sort((a, b) => a.localeCompare(b));
  }
}

async function subfoldersOf(path: string): Promise<string[]> {
  const entries = await readdir(path, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));
}

function sendReadError(reply: FastifyReply, error: unknown) {
  const code = (error as NodeJS.ErrnoException).code;
  if (code === 'ENOENT' || code === 'ENOTDIR') {
    return reply.code(404).send({ error: 'folder_not_found' });
  }
  if (code === 'EACCES' || code === 'EPERM') {
    return reply.code(403).send({ error: 'folder_not_readable' });
  }
  throw error;
}

export function registerFolderRoute(app: FastifyInstance, options: FolderRouteOptions = {}): void {
  const { wsl } = options;
  app.get<{ Querystring: { path?: string; environment?: string } }>('/api/folders', async (request, reply) => {
    let environment = request.query.environment;
    let requested = request.query.path;
    if (wsl !== undefined && (environment === undefined || environment === WINDOWS_ENVIRONMENT) && requested !== undefined) {
      const location = wslLocationOf(requested);
      if (location !== undefined) {
        environment = location.distribution;
        requested = location.linuxPath;
      }
    }
    if (wsl !== undefined && environment !== undefined && environment !== WINDOWS_ENVIRONMENT) {
      if (!isDistributionEnvironment(environment)) {
        return reply.code(400).send({ error: 'invalid_environment' });
      }
      if (requested !== undefined && !isLinuxAbsolutePath(requested)) {
        return reply.code(400).send({ error: 'invalid_path' });
      }
      // The first listing of a stopped distribution starts it: the user picked it.
      let path: string;
      try {
        path = linuxFolderForm(requested ?? (await wsl.home(environment)));
      } catch {
        return reply.code(404).send({ error: 'folder_not_found' });
      }
      try {
        const folders = await distributionSubfoldersOf(wsl, environment, path);
        const parent = path === '/' ? null : posix.dirname(path);
        return { path, parent, folders, environment };
      } catch (error) {
        return sendReadError(reply, error);
      }
    }
    const fallback = requested ?? homedir();
    if (!isAbsoluteFolder(fallback)) {
      return reply.code(400).send({ error: 'invalid_path' });
    }
    const path = isWindowsDrivePath(fallback) ? await windowsFolderForm(fallback) : resolve(fallback);
    try {
      const folders = await subfoldersOf(path);
      const parent = dirname(path) === path ? null : dirname(path);
      return { path, parent, folders };
    } catch (error) {
      return sendReadError(reply, error);
    }
  });
}
