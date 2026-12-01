// Tests of plan-macos_support, batch mac-shortcuts: PagePlatform spec.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isMacPage } from './page-platform';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('isMacPage', () => {
  // plan-macos_support/REQ-55, PagePlatform contract: navigator.platform when the browser gives no userAgentData
  it.each([
    ['MacIntel', true],
    ['macintosh', true],
    ['MACINTEL', true],
    ['Linux x86_64', false],
    ['Win32', false],
    ['', false],
  ])('gives the answer of navigator.platform "%s": %s', (platform, mac) => {
    vi.stubGlobal('navigator', { platform });
    expect(isMacPage()).toBe(mac);
  });

  // PagePlatform contract: userAgentData.platform wins over navigator.platform when the browser gives it
  it('reads userAgentData.platform first', () => {
    vi.stubGlobal('navigator', { platform: 'Linux x86_64', userAgentData: { platform: 'macOS' } });
    expect(isMacPage()).toBe(true);
    vi.stubGlobal('navigator', { platform: 'MacIntel', userAgentData: { platform: 'Linux' } });
    expect(isMacPage()).toBe(false);
  });

  // PagePlatform contract: no navigator → false
  it('gives false with no navigator', () => {
    vi.stubGlobal('navigator', undefined);
    expect(isMacPage()).toBe(false);
  });

  // PagePlatform contract: the answer is read again at each call
  it('follows a change of navigator between two calls', () => {
    vi.stubGlobal('navigator', { platform: 'MacIntel' });
    expect(isMacPage()).toBe(true);
    vi.stubGlobal('navigator', { platform: 'Linux x86_64' });
    expect(isMacPage()).toBe(false);
  });
});
