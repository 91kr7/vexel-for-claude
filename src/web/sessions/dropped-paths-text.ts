import { isMacPage, isWindowsBackend } from '../page-platform';

const PLAIN_PATH = /^[\p{L}\p{N}/._+,:=@%-]+$/u;
// Combining marks stay plain: macOS file names often hold decomposed accents.
const MAC_ESCAPED_CHARACTER = /[^\p{L}\p{M}\p{N}/._+,:=@%-]/gu;
const WINDOWS_PLAIN_PATH = /^[\p{L}\p{M}\p{N}\\/._+,:=@-]+$/u;

function shellWord(path: string, linux: boolean): string {
  if (linux) return linuxWord(path);
  if (isMacPage()) return path.replace(MAC_ESCAPED_CHARACTER, '\\$&');
  // Windows file names cannot hold a double quote, so the quotes need no escape.
  if (isWindowsBackend()) return WINDOWS_PLAIN_PATH.test(path) ? path : `"${path}"`;
  return linuxWord(path);
}

function linuxWord(path: string): string {
  return PLAIN_PATH.test(path) ? path : `'${path.replaceAll("'", "'\\''")}'`;
}

/** `options.linux` → the Linux quoting on every platform: the paths of a hosted WSL session. */
export function droppedPathsText(paths: readonly string[], options: { linux?: boolean } = {}): string {
  return paths.map((path) => `${shellWord(path, options.linux === true)} `).join('');
}
