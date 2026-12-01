// The client shortcut keys of the platform the browser runs on (plan-macos_support, assumptions "Mac key map" and "Key text").
// Each helper takes the Linux key and gives it back unchanged on Linux.
import type { Page } from '@playwright/test';

export const macKeys = process.platform === 'darwin';

const MAC_MODIFIERS: Record<string, string[]> = { Alt: ['Control', 'Meta'], Control: ['Meta'] };

/** The Playwright key of a client shortcut written with its Linux key, e.g. `Alt+KeyS` → `Control+Meta+KeyS` on macOS. */
export function clientKey(linuxKey: string): string {
  if (!macKeys) return linuxKey;
  const parts = linuxKey.split('+');
  const key = parts.pop()!;
  return [...new Set(parts.flatMap((modifier) => MAC_MODIFIERS[modifier] ?? [modifier])), key].join('+');
}

/** The modifier flags of a client shortcut written with its Linux key, for a synthetic `KeyboardEvent`. */
export function clientKeyFlags(linuxKey: string): Pick<KeyboardEventInit, 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'> {
  const parts = clientKey(linuxKey).split('+').slice(0, -1);
  return { ctrlKey: parts.includes('Control'), altKey: parts.includes('Alt'), shiftKey: parts.includes('Shift'), metaKey: parts.includes('Meta') };
}

const MAC_SYMBOLS: [string, string][] = [
  ['Ctrl', '⌃'],
  ['Alt', '⌥'],
  ['Shift', '⇧'],
  ['Meta', '⌘'],
];
const MAC_ARROWS: Record<string, string> = { Up: '↑', Down: '↓', Left: '←', Right: '→' };

/** The parts a key shows, from its Linux text, e.g. `Alt+Shift+Q` → `["Alt", "Shift", "Q"]`, on macOS `["⌃", "⇧", "⌘", "Q"]`. */
export function clientKeyParts(linuxText: string): string[] {
  const [, prefix = '', key = ''] = /^((?:(?:Ctrl|Alt|Shift)\+)*)(.+)$/.exec(linuxText) ?? [];
  const modifiers = prefix.split('+').filter(Boolean);
  if (!macKeys) return [...modifiers, key];
  const mac = new Set(modifiers.flatMap((modifier) => (modifier === 'Alt' ? ['Ctrl', 'Meta'] : modifier === 'Ctrl' ? ['Meta'] : [modifier])));
  return [...MAC_SYMBOLS.filter(([name]) => mac.has(name)).map(([, symbol]) => symbol), MAC_ARROWS[key] ?? key];
}

/** The text of one or more keys, from their Linux text joined by " / ", e.g. `Alt+S` → `⌃⌘S`, `Ctrl+= / Ctrl++` → `⌘= / ⌘+` on macOS. */
export function clientKeyText(linuxText: string): string {
  return linuxText
    .split(' / ')
    .map((key) => clientKeyParts(key).join(macKeys ? '' : '+'))
    .join(' / ');
}

/** The badges of a key in the shortcuts section, from its Linux text, e.g. `Alt+K` → `[Alt]+[K]`, on macOS `[⌃][⌘][K]`. */
export function clientKeyBadges(linuxText: string): string {
  return clientKeyParts(linuxText)
    .map((part) => `[${part}]`)
    .join(macKeys ? '' : '+');
}

/** Makes the page report macOS as its operating system, so the client uses the Mac keys on any machine. */
export async function reportMacPlatform(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'platform', { get: () => 'MacIntel', configurable: true });
    Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => ({ platform: 'macOS', brands: [], mobile: false }), configurable: true });
  });
}
