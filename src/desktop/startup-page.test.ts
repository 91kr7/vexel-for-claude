// Tests of plan-desktop_app, batch desktop-window: StartupPage spec (REQ-7), of plan-mac_title_bar, batch window-buttons (REQ-23), and of plan-ui_restyle, batch startup-page (REQ-36, REQ-38), of plan-cool_slate_light, batch cool-slate-palette (light palette), and of plan-golden_gate_dots, batches golden-gate-look (REQ-11), inactive-window (REQ-20) and alignment (REQ-23, REQ-34).
// The computed look is checked in the browser by e2e/window-buttons.spec.ts and e2e/title-bar.spec.ts.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { startupPageHtml, startupPageUrl } from './startup-page.js';

const LOADING = 'Starting the backend…';
const ERROR = 'The backend could not start.';

function decodeDataUrl(url: string): string {
  const comma = url.indexOf(',');
  const header = url.slice(0, comma);
  const payload = url.slice(comma + 1);
  return header.endsWith(';base64') ? Buffer.from(payload, 'base64').toString('utf8') : decodeURIComponent(payload);
}

describe('startupPageHtml', () => {
  it('loading → a complete document with the title and the waiting text, no error text', () => {
    const html = startupPageHtml({ kind: 'loading' });
    expect(html.trimStart()).toMatch(/^<!doctype html>/i);
    expect(html.trimEnd()).toMatch(/<\/html>$/i);
    expect(html).toMatch(/<title>Vexel for Claude<\/title>/);
    expect(html).toContain(LOADING);
    expect(html).not.toContain(ERROR);
  });

  it('error → the error text and the output lines in the given order', () => {
    const lines = ['first output line', 'second output line', 'Backend exited with code 1.'];
    const html = startupPageHtml({ kind: 'error', outputLines: lines });
    expect(html).toMatch(/<title>Vexel for Claude<\/title>/);
    expect(html).toContain(ERROR);
    expect(html).not.toContain(LOADING);
    const positions = lines.map((line) => html.indexOf(line));
    expect(positions.every((position) => position > html.indexOf(ERROR))).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it('error → HTML in an output line is escaped, never interpreted', () => {
    const html = startupPageHtml({ kind: 'error', outputLines: ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', 'a & b'] });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('a &amp; b');
  });

  // StartupPage rule, plan-mac_title_bar/REQ-23: one inline script, the only one the page policy allows, by its SHA-256 hash
  it.each([{ kind: 'loading' as const }, { kind: 'error' as const, outputLines: ['x'] }])(
    '$kind → one inline script, allowed by its hash and nothing else',
    (state) => {
      const html = startupPageHtml(state);
      const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
      expect(scripts).toHaveLength(1);
      expect(scripts[0]![1], 'no external source').not.toMatch(/\ssrc=/i);
      const policy = html.match(/<meta\b[^>]*http-equiv="Content-Security-Policy"[^>]*content="([^"]*)"/i)?.[1];
      expect(policy, 'the page declares its policy').toBeDefined();
      const scriptSrc = policy!.split(';').map((directive) => directive.trim()).find((directive) => directive.startsWith('script-src '));
      const hash = createHash('sha256').update(scripts[0]![2]!).digest('base64');
      expect(scriptSrc).toBe(`script-src 'sha256-${hash}'`);
    },
  );
});

describe('startup page text contrast', () => {
  const html = startupPageHtml({ kind: 'error', outputLines: ['x'] });
  const colour = (selector: string, property: string) => {
    const block = html.match(new RegExp(`^\\s*${selector.replace('.', '\\.')} \\{([^}]*)\\}`, 'm'))?.[1];
    const found = block?.match(new RegExp(`(?:^|[;\\s])${property}: (#[0-9a-f]{6})\\b`, 'i'))?.[1];
    if (!found) throw new Error(`no ${property} in ${selector}`);
    return found;
  };
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((at) => {
      const s = parseInt(hex.slice(at, at + 2), 16) / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };

  // plan-unified_ui/REQ-87
  it.each([
    ['main', 'body', 'body'],
    ['waiting', '.message', 'body'],
    ['error', '.error', 'body'],
    ['output', '.output', '.output'],
  ])('the %s text reaches 4.5:1 on its background', (_name, text, surface) => {
    const [a, b] = [luminance(colour(text, 'color')), luminance(colour(surface, 'background'))];
    expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });
});

describe('startupPageUrl', () => {
  it.each([{ kind: 'loading' as const }, { kind: 'error' as const, outputLines: ['line with spaces, # and %'] }])(
    '$kind → a data:text/html URL of the same document',
    (state) => {
      const url = startupPageUrl(state);
      expect(url).toMatch(/^data:text\/html[;,]/);
      expect(decodeDataUrl(url)).toBe(startupPageHtml(state));
    },
  );
});
