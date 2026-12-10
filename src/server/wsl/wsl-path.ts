import path from 'node:path';

export interface WslLocation {
  distribution: string;
  linuxPath: string;
}

const DISTRIBUTION_NAME = /^[A-Za-z0-9._-]+$/;
const WSL_SHARE_PATH = /^[\\/]{2}(?:wsl\.localhost|wsl\$)[\\/]([^\\/]+)([\\/].*)?$/i;
const DRIVE_PATH = /^([A-Za-z]):([\\/].*)?$/;
const DEFAULT_MOUNT_ROOT = '/mnt';

/** The environment of the Windows side, as opposed to a distribution name. */
export const WINDOWS_ENVIRONMENT = 'Windows';

/** `true` when `environment` names a distribution: set, not "Windows", a valid name. */
export function isDistributionEnvironment(environment: string | undefined): environment is string {
  return environment !== undefined && environment !== WINDOWS_ENVIRONMENT && isDistributionName(environment);
}

export function isDistributionName(name: string): boolean {
  return DISTRIBUTION_NAME.test(name) && name !== '.' && name !== '..';
}

/** `true` for an absolute Linux path, e.g. `/home/me`. */
export function isLinuxAbsolutePath(folder: string): boolean {
  return folder.startsWith('/') && !folder.includes('\0');
}

/** One text for each Linux folder: no repeated or trailing `/`, no `.` or `..` parts. */
export function linuxFolderForm(folder: string): string {
  return path.posix.normalize(folder).replace(/(.)\/$/, '$1');
}

function linuxRestOf(rest: string | undefined): string {
  return linuxFolderForm(`/${(rest ?? '').replace(/\\/g, '/')}`);
}

/** The distribution and Linux path of a `\\wsl.localhost\<d>\...` or `\\wsl$\<d>\...` path. */
export function wslLocationOf(windowsPath: string): WslLocation | undefined {
  const match = WSL_SHARE_PATH.exec(windowsPath);
  const distribution = match?.[1];
  if (match === null || distribution === undefined || !isDistributionName(distribution)) return undefined;
  return { distribution, linuxPath: linuxRestOf(match[2]) };
}

/** The path that `wslpath -u` gives for a Windows path inside `distribution`; `undefined` when it gives none. */
export function distributionPathOf(windowsPath: string, distribution: string, mountRoot = DEFAULT_MOUNT_ROOT): string | undefined {
  const drive = DRIVE_PATH.exec(windowsPath);
  if (drive?.[1] !== undefined) {
    const rest = linuxRestOf(drive[2]);
    return `${mountRoot}/${drive[1].toLowerCase()}${rest === '/' ? '' : rest}`;
  }
  const location = wslLocationOf(windowsPath);
  if (location === undefined || location.distribution.toLowerCase() !== distribution.toLowerCase()) return undefined;
  return location.linuxPath;
}
