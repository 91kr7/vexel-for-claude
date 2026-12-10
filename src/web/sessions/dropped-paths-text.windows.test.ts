// @vitest-environment jsdom
// Tests of plan-windows_native, batch windows-keys: droppedPathsText spec on a Windows backend (REQ-56).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { droppedPathsText } from './dropped-paths-text';

const backend = (platform: string) => document.documentElement.setAttribute('data-backend-platform', platform);

beforeEach(() => {
  vi.stubGlobal('navigator', { platform: 'Win32' });
  backend('windows');
});
afterEach(() => {
  document.documentElement.removeAttribute('data-backend-platform');
  vi.unstubAllGlobals();
});

describe('droppedPathsText on a Windows backend', () => {
  it('keeps a path of plain characters as it is, with one space after it', () => {
    expect(droppedPathsText(['C:\\Users\\me\\plan.md'])).toBe('C:\\Users\\me\\plan.md ');
  });

  it('keeps the other plain characters: / _ - + , = @ and letters of any script', () => {
    expect(droppedPathsText(['C:\\a_b-c+d,e=f@g\\x/y.txt'])).toBe('C:\\a_b-c+d,e=f@g\\x/y.txt ');
    expect(droppedPathsText(['D:\\Документы\\città\\1.md'])).toBe('D:\\Документы\\città\\1.md ');
  });

  it('keeps combining marks as plain', () => {
    const decomposed = 'C:\\cafe\u0301\\a.md';
    expect(droppedPathsText([decomposed])).toBe(`${decomposed} `);
  });

  // Batch scenario "A dropped file inserts its Windows path"
  it('wraps a path with a space in double quotes', () => {
    expect(droppedPathsText(['C:\\Users\\me\\My Docs\\plan.md'])).toBe('"C:\\Users\\me\\My Docs\\plan.md" ');
  });

  it.each(['&', '(', ')', "'", '%', '!', '^', ';', '$', '~', '#'])('wraps a path with %s in double quotes, escaping nothing', (special) => {
    const file = `C:\\tmp\\a${special}b.txt`;
    expect(droppedPathsText([file])).toBe(`"${file}" `);
  });

  it('gives each path in order, each followed by one space', () => {
    expect(droppedPathsText(['C:\\a.txt', 'C:\\My Docs', 'D:\\b'])).toBe('C:\\a.txt "C:\\My Docs" D:\\b ');
  });

  it('gives an empty string for no paths', () => {
    expect(droppedPathsText([])).toBe('');
  });

  // droppedPathsText: Linux keeps its single quotes; the platform is read again at each call
  it('goes back to the Linux quoting when the backend is not Windows', () => {
    expect(droppedPathsText(['C:\\My Docs'])).toBe('"C:\\My Docs" ');
    backend('other');
    expect(droppedPathsText(['/home/me/My Docs'])).toBe("'/home/me/My Docs' ");
    expect(droppedPathsText(['C:\\x'])).toBe("'C:\\x' ");
  });
});
