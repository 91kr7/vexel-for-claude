import { isMacPage } from '../page-platform';

const PLAIN_PATH = /^[\p{L}\p{N}/._+,:=@%-]+$/u;
// Combining marks stay plain: macOS file names often hold decomposed accents.
const MAC_ESCAPED_CHARACTER = /[^\p{L}\p{M}\p{N}/._+,:=@%-]/gu;

function shellWord(path: string): string {
  if (isMacPage()) return path.replace(MAC_ESCAPED_CHARACTER, '\\$&');
  return PLAIN_PATH.test(path) ? path : `'${path.replaceAll("'", "'\\''")}'`;
}

export function droppedPathsText(paths: readonly string[]): string {
  return paths.map((path) => `${shellWord(path)} `).join('');
}
