import { realpath, stat } from 'node:fs/promises';
import path, { type PlatformPath } from 'node:path';
import { windowsFolderForm } from '../folders/windows-folder-form.js';
import { type WslDistributionAccess, wslWindowsPath } from '../wsl/wsl-distribution-access.js';
import { isDistributionEnvironment, isLinuxAbsolutePath, linuxFolderForm, WINDOWS_ENVIRONMENT } from '../wsl/wsl-path.js';
import { GitRunner } from './git-runner.js';

/** How the git lookups reach the folders of one environment. */
export interface GitFolders {
  /** Path functions of the folder paths. */
  path: PlatformPath;
  /** The path of `folder` that the backend reads with its own file functions. */
  readable(folder: string): string;
  /** `folder` with its links resolved, in folder form; `undefined` when it is not a folder. */
  realFolder(folder: string): Promise<string | undefined>;
}

export const LOCAL_GIT_FOLDERS: GitFolders = {
  path,
  readable: (folder) => folder,
  realFolder: async (folder) => {
    try {
      const real = await realpath(folder);
      return (await stat(real)).isDirectory() ? await windowsFolderForm(real) : undefined;
    } catch {
      return undefined;
    }
  },
};

const DRIVE_MOUNT = /^\/mnt\/([a-z])(\/.*)?$/;
const REAL_FOLDER_SCRIPT = 'cd -P -- "$1" 2>/dev/null && pwd -P';

// \\wsl.localhost refuses the Windows drives under /mnt: they are read from Windows.
function readableInDistribution(distribution: string, folder: string): string {
  const drive = DRIVE_MOUNT.exec(folder);
  if (drive?.[1] !== undefined) return path.win32.join(`${drive[1].toUpperCase()}:\\`, drive[2] ?? '');
  return wslWindowsPath(distribution, folder);
}

export function distributionGitFolders(wsl: Pick<WslDistributionAccess, 'run'>, distribution: string): GitFolders {
  return {
    path: path.posix,
    readable: (folder) => readableInDistribution(distribution, folder),
    realFolder: async (folder) => {
      const result = await wsl.run(distribution, ['sh', '-c', REAL_FOLDER_SCRIPT, 'sh', folder]).catch(() => undefined);
      const real = result?.stdout.replace(/\n$/, '');
      return result?.exitCode === 0 && real !== undefined && isLinuxAbsolutePath(real) ? linuxFolderForm(real) : undefined;
    },
  };
}

export type GitRunnerLike = Pick<GitRunner, 'run' | 'runCapped'>;

export interface GitRouteOptions {
  /** Set on a Windows backend: the folders of a WSL distribution run the git of that distribution. */
  wsl?: Pick<WslDistributionAccess, 'run'>;
  /** The runner of a distribution. Default: a GitRunner of that distribution. */
  distributionRunner?: (distribution: string) => GitRunnerLike;
}

export type GitTarget<R> = { folder: string; runner: R | GitRunnerLike; folders: GitFolders } | { error: 'invalid_path' | 'invalid_environment' };

/** The folder, runner and folder functions of a git request, from its `path` and `environment`. */
export function gitTargetOf<R extends Pick<GitRunner, 'run'>>(
  runner: R,
  options: GitRouteOptions,
  requested: string | undefined,
  environment: string | undefined,
): GitTarget<R> {
  const { wsl } = options;
  if (wsl !== undefined && environment !== undefined && environment !== WINDOWS_ENVIRONMENT) {
    if (!isDistributionEnvironment(environment)) return { error: 'invalid_environment' };
    if (requested === undefined || !isLinuxAbsolutePath(requested)) return { error: 'invalid_path' };
    const distributionRunner = options.distributionRunner?.(environment) ?? new GitRunner('git', { distribution: environment });
    return { folder: linuxFolderForm(requested), runner: distributionRunner, folders: distributionGitFolders(wsl, environment) };
  }
  if (requested === undefined || !path.isAbsolute(requested)) return { error: 'invalid_path' };
  return { folder: path.resolve(requested), runner, folders: LOCAL_GIT_FOLDERS };
}
