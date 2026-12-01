import { useEffect, useRef } from 'react';
import { isMacPage } from './page-platform';
import { type ShortcutCommand, shortcutCommandOf } from './shortcut-map';

const MAC_EDITING_LETTERS = ['c', 'v', 'x', 'z', 'a'];

function dialogOpen(): boolean {
  return document.querySelector('[aria-modal="true"]') !== null;
}

export function isMacEditingKey(event: KeyboardEvent): boolean {
  if (!isMacPage() || !event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return false;
  return MAC_EDITING_LETTERS.some((letter) => event.key?.toLowerCase() === letter || event.code === `Key${letter.toUpperCase()}`);
}

export function useShortcutKeys(run: (command: ShortcutCommand) => void): void {
  const runRef = useRef(run);
  runRef.current = run;
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isMacEditingKey(event)) return;
      const command = shortcutCommandOf(event);
      if (!command || dialogOpen()) return;
      event.preventDefault();
      event.stopPropagation();
      runRef.current(command);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);
}
