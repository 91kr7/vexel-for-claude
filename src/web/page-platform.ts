interface PlatformNavigator {
  platform?: string;
  userAgentData?: { platform?: string };
}

export function isMacPage(): boolean {
  const browser = globalThis.navigator as PlatformNavigator | undefined;
  const platform = browser?.userAgentData?.platform || browser?.platform || '';
  return /^mac/i.test(platform);
}
