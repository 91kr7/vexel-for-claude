import type { CSSProperties } from 'react';

export function folderNameOf(folder: string): string {
  return folder.split('/').filter((segment) => segment !== '').pop() ?? folder;
}

export function initialsOf(folder: string): string {
  const words = folderNameOf(folder)
    .split(/[-_ ]+/)
    .filter((word) => word !== '');
  const [first, second] = words;
  if (first === undefined) return '';
  const letters = second === undefined ? Array.from(first).slice(0, 2) : [Array.from(first)[0], Array.from(second)[0]];
  return letters.join('').toUpperCase();
}

const AVATAR_COLORS = 6;

/** The same folder path always gives the same colour token. */
export function avatarColor(folder: string): string {
  let hash = 0;
  for (const character of folder) hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0;
  return `var(--avatar-color-${(hash % AVATAR_COLORS) + 1})`;
}

export function Avatar({ folder }: { folder: string }) {
  return (
    <span className="avatar" style={{ '--avatar-color': avatarColor(folder) } as CSSProperties} aria-hidden="true">
      {initialsOf(folder)}
    </span>
  );
}
