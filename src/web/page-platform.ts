export const BACKEND_PLATFORM_ATTRIBUTE = 'data-backend-platform';

interface PlatformNavigator {
  platform?: string;
  userAgentData?: { platform?: string };
}

export function isMacPage(): boolean {
  const browser = globalThis.navigator as PlatformNavigator | undefined;
  const platform = browser?.userAgentData?.platform || browser?.platform || '';
  return /^mac/i.test(platform);
}

export function isWindowsBackend(): boolean {
  const root = (globalThis.document as Document | undefined)?.documentElement;
  return root?.getAttribute(BACKEND_PLATFORM_ATTRIBUTE) === 'windows';
}
