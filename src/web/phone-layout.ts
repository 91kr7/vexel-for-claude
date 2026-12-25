import { useSyncExternalStore } from 'react';

/** Also the one condition of `phone-layout.css`. */
export const PHONE_LAYOUT_QUERY = '(max-width: 600px) and (pointer: coarse)';

const phoneMedia = (): MediaQueryList | undefined => (typeof window === 'undefined' ? undefined : window.matchMedia?.(PHONE_LAYOUT_QUERY));

export function isPhoneLayout(): boolean {
  return phoneMedia()?.matches ?? false;
}

function subscribe(listener: () => void): () => void {
  const media = phoneMedia();
  media?.addEventListener('change', listener);
  return () => media?.removeEventListener('change', listener);
}

export function usePhoneLayout(): boolean {
  return useSyncExternalStore(subscribe, isPhoneLayout, () => false);
}
