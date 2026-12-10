// @vitest-environment jsdom
// droppedPathsText with { linux: true }, the paths of a hosted WSL session: plan-windows_native/REQ-76.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { droppedPathsText } from './dropped-paths-text';

afterEach(() => {
  document.documentElement.removeAttribute('data-backend-platform');
  vi.unstubAllGlobals();
});

describe('droppedPathsText with the Linux option', () => {
  it.each([
    ['a Windows backend', 'Win32', 'windows'],
    ['a macOS page', 'MacIntel', 'linux'],
    ['a Linux page', 'Linux x86_64', 'linux'],
  ])('gives the Linux quoting on %s', (_name, platform, backend) => {
    vi.stubGlobal('navigator', { platform });
    document.documentElement.setAttribute('data-backend-platform', backend);
    expect(droppedPathsText(['/mnt/c/Users/me/My Docs/plan.md'], { linux: true })).toBe("'/mnt/c/Users/me/My Docs/plan.md' ");
  });

  it('gives the same text as the Linux quoting with no option on a Linux page', () => {
    vi.stubGlobal('navigator', { platform: 'Linux x86_64' });
    const paths = ['/home/me/plain.md', "/home/me/it's (1).txt"];
    const linuxText = droppedPathsText(paths);
    document.documentElement.setAttribute('data-backend-platform', 'windows');
    vi.stubGlobal('navigator', { platform: 'Win32' });
    expect(droppedPathsText(paths, { linux: true })).toBe(linuxText);
  });
});
