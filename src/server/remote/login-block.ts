import { isIPv6 } from 'node:net';

interface Entry {
  attempts: number[];
  blockedUntil: number;
}

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const BLOCK_MS = 15 * 60 * 1000;
const MAX_NETWORKS = 10_000;

function networkOf(address: string): string {
  const host = address.split('%')[0] ?? '';
  if (!isIPv6(host)) return host;
  // The URL parser gives the short form, with only hexadecimal groups.
  const [left = '', right] = new URL(`http://[${host}]`).hostname.slice(1, -1).split('::');
  const head = left === '' ? [] : left.split(':');
  const tail = right ? right.split(':') : [];
  const groups = [...head, ...Array<string>(8 - head.length - tail.length).fill('0'), ...tail];
  if (groups.slice(0, 5).every((group) => group === '0') && groups[5] === 'ffff') {
    return groups
      .slice(6)
      .map((group) => parseInt(group, 16))
      .flatMap((group) => [group >> 8, group & 0xff])
      .join('.');
  }
  return `${groups.slice(0, 4).join(':')}::/64`;
}

export class LoginBlock {
  readonly #now: () => number;
  readonly #entries = new Map<string, Entry>();

  constructor({ now = Date.now }: { now?: () => number } = {}) {
    this.#now = now;
  }

  isBlocked(address: string): boolean {
    const entry = this.#entries.get(networkOf(address));
    return entry !== undefined && this.#now() < entry.blockedUntil;
  }

  count(address: string): void {
    const network = networkOf(address);
    const time = this.#now();
    let entry = this.#entries.get(network);
    if (!entry) {
      const oldest = this.#entries.size >= MAX_NETWORKS ? this.#entries.keys().next().value : undefined;
      if (oldest !== undefined) this.#entries.delete(oldest);
      entry = { attempts: [], blockedUntil: 0 };
      this.#entries.set(network, entry);
    }
    entry.attempts = [...entry.attempts.filter((at) => time - at < WINDOW_MS), time];
    if (entry.attempts.length >= MAX_ATTEMPTS) {
      entry.attempts = [];
      entry.blockedUntil = time + BLOCK_MS;
    }
  }

  clear(address: string): void {
    this.#entries.delete(networkOf(address));
  }
}
