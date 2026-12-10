// @vitest-environment jsdom
// Tests of plan-windows_native, batch windows-keys: PagePlatform spec, isWindowsBackend().
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BACKEND_PLATFORM_ATTRIBUTE, isMacPage, isWindowsBackend } from './page-platform';

const root = () => document.documentElement;

beforeEach(() => {
  vi.stubGlobal('navigator', { platform: 'Win32' });
});
afterEach(() => {
  vi.unstubAllGlobals();
  root().removeAttribute('data-backend-platform');
});

describe('isWindowsBackend', () => {
  it('names the attribute data-backend-platform', () => {
    expect(BACKEND_PLATFORM_ATTRIBUTE).toBe('data-backend-platform');
  });

  // plan-windows_native/REQ-48: the Windows rules follow the backend signal on the page root
  it('is true when the page root carries data-backend-platform="windows"', () => {
    root().setAttribute('data-backend-platform', 'windows');
    expect(isWindowsBackend()).toBe(true);
  });

  it.each(['other', 'linux', 'Windows', ''])('is false for the value "%s"', (value) => {
    root().setAttribute('data-backend-platform', value);
    expect(isWindowsBackend()).toBe(false);
  });

  // PagePlatform rule: a Windows browser on a WSL backend has no signal, so it keeps the Linux rules
  it('is false with no attribute, even in a Windows browser', () => {
    expect(isWindowsBackend()).toBe(false);
  });

  it('is false with no document', () => {
    vi.stubGlobal('document', undefined);
    expect(isWindowsBackend()).toBe(false);
  });

  it('reads the attribute again at each call', () => {
    expect(isWindowsBackend()).toBe(false);
    root().setAttribute('data-backend-platform', 'windows');
    expect(isWindowsBackend()).toBe(true);
    root().setAttribute('data-backend-platform', 'other');
    expect(isWindowsBackend()).toBe(false);
  });

  // plan-windows_native/REQ-48: Windows keeps isMacPage() false, so it keeps the Linux keys
  it('leaves isMacPage() false on a Windows backend', () => {
    root().setAttribute('data-backend-platform', 'windows');
    expect(isMacPage()).toBe(false);
  });
});
