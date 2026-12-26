import { useEffect } from 'react';

// TypeScript leaves the method out: not every browser has it.
type LockableOrientation = { lock?: (orientation: 'portrait') => Promise<void> };

async function requestPortrait(): Promise<void> {
  try {
    await (window.screen.orientation as LockableOrientation | undefined)?.lock?.('portrait');
  } catch {
    // Chrome refuses outside full screen: the manifest asks for portrait too.
  }
}

export function usePortraitRequest(installedApp: boolean): void {
  useEffect(() => {
    if (installedApp) void requestPortrait();
  }, [installedApp]);
}
