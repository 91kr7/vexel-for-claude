// Unit tests of the WebEntry head scripts (module app), plan-windows_native batch windows-window: the first look mark.
import { describe, expect, it } from 'vitest';

const html = Object.values(import.meta.glob<string>('./index.html', { query: '?raw', import: 'default', eager: true }))[0] ?? '';
const head = html.slice(0, html.indexOf('</head>'));
const inlineScript = /<script>([\s\S]*?)<\/script>/.exec(head)?.[1] ?? '';

type LookStorage = { getItem: (key: string) => string | null };

/** Runs the inline head script against a page root that may already carry the backend platform mark. */
function runHead(backendPlatform: string | undefined, storage: LookStorage | 'unreachable'): Map<string, string> {
  const attributes = new Map<string, string>();
  if (backendPlatform !== undefined) attributes.set('data-backend-platform', backendPlatform);
  const documentElement = {
    getAttribute: (name: string) => attributes.get(name) ?? null,
    setAttribute: (name: string, value: string) => void attributes.set(name, String(value)),
  };
  const meta = { setAttribute: () => {} };
  const localStorage: LookStorage =
    storage === 'unreachable'
      ? {
          getItem: () => {
            throw new Error('SecurityError');
          },
        }
      : storage;
  new Function('document', 'localStorage', inlineScript)({ documentElement, querySelector: () => meta }, localStorage);
  return attributes;
}

const saved = (look?: string): LookStorage => ({ getItem: (key) => (key === 'ai-client.look' ? (look ?? null) : null) });

describe('WebEntry head', () => {
  it('loads the backend platform signal as a blocking classic script before the inline script', () => {
    const signal = /<script\b[^>]*\bsrc="\/api\/backend-platform\.js"[^>]*><\/script>/.exec(head);
    expect(signal, 'the signal script is in the head').not.toBeNull();
    expect(signal![0]).not.toMatch(/\b(async|defer|type="module")\b/);
    expect(signal!.index).toBeLessThan(head.indexOf('<script>'));
    expect(inlineScript.length).toBeGreaterThan(0);
  });

  // plan-windows_native/REQ-25: with no saved look, a Windows backend gives the Windows 11 look
  it('marks windows11 with no saved look when the backend runs on Windows', () => {
    expect(runHead('windows', saved()).get('data-look')).toBe('windows11');
  });

  // plan-windows_native/REQ-29: any other backend, or no mark (failed load), keeps the current look
  it.each([['other'], [undefined]])('marks vexel with no saved look when the backend platform mark is %s', (platform) => {
    expect(runHead(platform, saved()).get('data-look')).toBe('vexel');
  });

  // plan-windows_native/REQ-28: a valid saved look always wins
  it.each([
    ['windows', 'vexel', 'vexel'],
    ['windows', 'windows11', 'windows11'],
    ['other', 'windows11', 'windows11'],
    ['other', 'vexel', 'vexel'],
  ])('backend %s with saved look %s marks %s', (platform, look, expected) => {
    expect(runHead(platform, saved(look)).get('data-look')).toBe(expected);
  });

  it.each([
    ['windows', 'windows11'],
    ['other', 'vexel'],
  ])('backend %s with an unknown saved value marks the start look %s', (platform, expected) => {
    expect(runHead(platform, saved('aero')).get('data-look')).toBe(expected);
  });

  it.each([
    ['windows', 'windows11'],
    ['other', 'vexel'],
  ])('backend %s with storage not reachable marks the start look %s', (platform, expected) => {
    expect(runHead(platform, 'unreachable').get('data-look')).toBe(expected);
  });
});
