import { useCallback, useSyncExternalStore } from 'react';
import { dissolveColors } from './color-dissolve';
import { BACKEND_PLATFORM_ATTRIBUTE } from '../page-platform';
import type { ColorChange } from './theme-store';

export type Look = 'vexel' | 'windows11';

export const START_LOOK: Look = 'vexel';

export const LOOK_KEY = 'ai-client.look';

export { BACKEND_PLATFORM_ATTRIBUTE };

type LookRoot = Pick<Element, 'setAttribute'>;
type LookStorage = Pick<Storage, 'setItem'>;

export function isLook(value: unknown): value is Look {
  return value === 'vexel' || value === 'windows11';
}

// The look of a page with no saved look: Windows 11 only when the backend runs natively on Windows.
export function startLookOf(backendPlatform: string | null): Look {
  return backendPlatform === 'windows' ? 'windows11' : START_LOOK;
}

export class LookStore {
  readonly #root: LookRoot;
  readonly #storage: LookStorage | undefined;
  readonly #change: ColorChange;
  readonly #listeners = new Set<() => void>();
  #look: Look;

  constructor(root: LookRoot, initial: Look = START_LOOK, storage?: LookStorage, change: ColorChange = (apply) => apply()) {
    this.#root = root;
    this.#storage = storage;
    this.#change = change;
    this.#look = initial;
    this.#mark();
  }

  toggle(): void {
    this.#look = this.#look === 'vexel' ? 'windows11' : 'vexel';
    try {
      this.#storage?.setItem(LOOK_KEY, this.#look);
    } catch {
      // The look still applies to this page when the browser refuses to store it.
    }
    // Marks the active look: a later toggle may already have replaced it.
    this.#change(() => {
      this.#mark();
      for (const listener of this.#listeners) listener();
    });
  }

  #mark(): void {
    this.#root.setAttribute('data-look', this.#look);
  }

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  getSnapshot = (): Look => this.#look;
}

let pageStore: LookStore | undefined;

function pageStorage(): LookStorage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

export function pageLookStore(): LookStore {
  if (pageStore) return pageStore;
  const root = document.documentElement;
  const mark = root.getAttribute('data-look');
  const initial = isLook(mark) ? mark : startLookOf(root.getAttribute(BACKEND_PLATFORM_ATTRIBUTE));
  pageStore = new LookStore(root, initial, pageStorage(), dissolveColors);
  return pageStore;
}

export function useLook(store: LookStore = pageLookStore()): { look: Look; toggleLook: () => void } {
  const look = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const toggleLook = useCallback(() => store.toggle(), [store]);
  return { look, toggleLook };
}
