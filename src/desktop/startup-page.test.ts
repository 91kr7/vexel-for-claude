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

// plan-ui_restyle/REQ-36, REQ-38: the inline style repeats the top bar and WindowButtons values
describe('startupPageHtml style (plan-ui_restyle)', () => {
  const style = (html: string) => [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((match) => match[1]).join('\n');
  const css = style(startupPageHtml({ kind: 'loading' })).replace(/\s+/g, ' ');

  // plan-dark_blue_theme/REQ-6, REQ-8: the bar follows the 38 px client title bar.
  it('the bar is 38 px high, no longer 44 or 48 px', () => {
    expect(css).toMatch(/\.title-bar \{[^}]*height: ?38px/);
    expect(css).not.toMatch(/height: ?(44|48)px/);
  });

  // plan-golden_gate_dots/REQ-27 to REQ-33 replace the darker press of REQ-38: a pressed dot lights up, with no filter.
  it('REQ-38, replaced: a pressed dot takes no brightness filter', () => {
    expect(css).not.toMatch(/brightness\(/);
  });
});

// plan-golden_gate_dots/REQ-11, StartupPage "Shows": the dots repeat the ThemeTokens values of the Golden Gate dots
describe('startupPageHtml dots (plan-golden_gate_dots)', () => {
  const style = (html: string) => [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((match) => match[1]).join('\n');
  const css = style(startupPageHtml({ kind: 'loading' })).replace(/\s+/g, ' ').toLowerCase();
  // Rules of the hover state: the press (`:active:hover`) and the inactive group with the pointer away (`:not(:hover)`) are other states.
  const hoverRules = [...css.matchAll(/([^{}]*:hover[^{}]*)\{([^}]*)\}/g)]
    .map((m) => ({ selector: m[1]!.trim(), body: m[2]! }))
    .filter(({ selector }) => !selector.includes(':active') && !selector.includes(':not(:hover)'));

  it.each([
    ['red', '#fa6e64', '#c4241b', '#9a0000'],
    ['yellow', '#f9bb2c', '#b0690a', '#b03f00'],
    ['green', '#62cc32', '#23800a', '#2a6a00'],
  ])('%s dot: fill %s, border %s, symbol %s', (_, fill, border, symbol) => {
    for (const colour of [fill, border, symbol]) expect(css).toContain(colour);
  });

  it('none of the previous dot colours or the black symbols at 60 % are left', () => {
    for (const old of ['#e0443c', '#e8b616', '#25b033', '#ff5f57', '#febc2e', '#28c840']) expect(css, old).not.toContain(old);
    expect(css).not.toMatch(/rgba\(0, ?0, ?0, ?0?\.6\)/);
  });

  it('14 px circles with a 0.5 px inset hairline and no CSS border', () => {
    expect(css).toMatch(/\.window-button \{[^}]*width: ?14px/);
    expect(css).toMatch(/\.window-button \{[^}]*height: ?14px/);
    expect(css).toMatch(/\.window-button \{[^}]*border: ?(none|0)\s*;/);
    expect(css).toMatch(/\.window-button \{[^}]*box-shadow: ?inset 0 0 0 0?\.5px /);
  });

  it('no glow and no brightness on hover', () => {
    expect(css).not.toMatch(/brightness\(1\.08\)/);
    expect(css).not.toMatch(/0 0 8px 1px/);
    for (const { selector, body } of hoverRules) expect(body, selector).not.toMatch(/(?:^|;)\s*(?:filter|box-shadow):/);
  });


  // plan-golden_gate_dots/REQ-20, StartupPage "inactive window": the light greys of ThemeTokens, never the dark ones.
  // The blur and focus behaviour runs in the browser, under the page policy: e2e/window-buttons.spec.ts.
  it('inactive group → fill #d4d4d4 and border #b4b4b4, in rules of the inactive class', () => {
    const inactiveBodies = [...css.matchAll(/([^{}]*\.inactive[^{}]*)\{([^}]*)\}/g)].map((m) => m[2]!).join(';');
    expect(inactiveBodies).toContain('#d4d4d4');
    expect(inactiveBodies).toContain('#b4b4b4');
    for (const dark of ['#545459', '#404045']) expect(css, dark).not.toContain(dark);
  });
});

// plan-golden_gate_dots/REQ-23, StartupPage "Shows": the dots start 20 px from the left edge, as the TopBar dots.
// The script hash is checked above; the laid-out distance is checked in the browser by e2e/window-buttons.spec.ts.
describe('startupPageHtml dot distance (plan-golden_gate_dots)', () => {
  const css = [...startupPageHtml({ kind: 'loading' }).matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((match) => match[1]).join('\n').replace(/\s+/g, ' ');
  const rule = (selector: string) => css.match(new RegExp(`(?:^|[\\s}])${selector.replace('.', '\\.')} \\{([^}]*)\\}`))?.[1] ?? '';
  /** Left value of a box property, from its longhand or its 1 to 4 value shorthand. */
  const leftOf = (body: string, property: 'padding' | 'margin') => {
    const longhand = body.match(new RegExp(`(?:^|;)\\s*${property}-left: ?([^;]+)`))?.[1];
    if (longhand) return parseFloat(longhand);
    const values = body.match(new RegExp(`(?:^|;)\\s*${property}: ?([^;]+)`))?.[1]?.trim().split(' ');
    if (!values) return 0;
    return parseFloat(values[values.length === 4 ? 3 : values.length === 1 ? 0 : 1]!);
  };

  it('the bar and the button group put the red dot 20 px from the left edge, no longer 14 px', () => {
    expect(leftOf(rule('.title-bar'), 'padding') + leftOf(rule('.window-buttons'), 'margin') + leftOf(rule('.window-buttons'), 'padding')).toBe(20);
  });
});

// plan-golden_gate_dots/REQ-34, StartupPage "Shows": the rest glow, the press highlight and the fades of the WindowButtons,
// with the ThemeTokens values repeated. The computed look, the same as in the top bar, is checked by e2e/window-buttons.spec.ts.
describe('startupPageHtml rest glow and press highlight (plan-golden_gate_dots)', () => {
  const css = [...startupPageHtml({ kind: 'loading' }).matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)]
    .map((match) => match[1])
    .join('\n')
    .replace(/\s+/g, ' ')
    .toLowerCase();
  const rules = [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map((m) => ({ selector: m[1]!.trim(), body: m[2]! }));
  const bodiesOf = (test: (selector: string) => boolean) =>
    rules
      .filter((r) => test(r.selector))
      .map((r) => r.body)
      .join(';');
  const pressed = (selector: string) => /:active:hover|:hover:active/.test(selector);
  const shadow = /(rgb\(0 0 0 \/ 0?\.1\)|rgba\(0, ?0, ?0, ?0?\.1\))/;

  it.each([
    ['red', '#fca39a', '#e4554a', '#ff9c90', '#ffc4bc', /rgba?\(255,? 120,? 110,? (\/ )?0?\.55\)/, '#d40000'],
    ['yellow', '#fdd862', '#eaa21c', '#fdf843', '#fdfd78', /rgba?\(250,? 230,? 60,? (\/ )?0?\.6\)/, '#ff5300'],
    ['green', '#a0e27a', '#4cb522', '#8eea5c', '#c2f79e', /rgba?\(120,? 220,? 80,? (\/ )?0?\.55\)/, '#1f9900'],
  ])('%s dot: glow %s, rim %s, pressed %s, pressed glow %s, halo, pressed symbol %s', (_, glow, rim, fill, pressedGlow, halo, symbol) => {
    for (const colour of [glow, rim, fill, pressedGlow, symbol]) expect(css, colour).toContain(colour);
    expect(css).toMatch(halo);
  });

  it('at rest → a radial gradient centred at 50 % 80 %, the fill at 55 %, a 0.5 px inset hairline and a 0 1px 1.5px shadow below', () => {
    const rest = bodiesOf((s) => /\.window-button\b/.test(s) && !s.includes(':') && !s.includes('.inactive'));
    expect(rest).toMatch(/radial-gradient\([^;]*at 50% 80%[^;]*55%/);
    expect(rest).toMatch(/border: ?(none|0)\s*;/);
    expect(rest).toMatch(new RegExp(`box-shadow: ?inset 0 0 0 0?\\.5px [^,;]+, ?0 1px 1\\.5px ${shadow.source}`));
  });

  it('pressed with the pointer over the dot → an opaque layer with a 0 0 3px 1px halo, scale 1.12 above the neighbours, no filter', () => {
    const before = bodiesOf((s) => /\.window-button::before/.test(s) && !s.includes(':active'));
    expect(before).toMatch(/opacity: ?0\b/);
    expect(before, 'the layer covers the dot exactly').toMatch(/(?:^|;)\s*inset: ?0\s*;/);
    expect(before).toMatch(/box-shadow: ?0 0 3px 1px/);
    expect(before).toMatch(/radial-gradient\([^;]*70%/);
    const pressedLayer = bodiesOf((s) => pressed(s) && s.includes('::before'));
    expect(pressedLayer).toMatch(/opacity: ?1\b/);
    const pressedButton = bodiesOf((s) => pressed(s) && !s.includes('::before'));
    expect(pressedButton).toMatch(/transform: ?scale\(1\.12\)/);
    expect(pressedButton).toMatch(/z-index: ?1\b/);
    expect(bodiesOf(pressed)).not.toMatch(/(?:^|;)\s*filter:/);
  });

  it('only a press with the pointer over the dot shows the highlight: no rule for a plain :active', () => {
    for (const { selector } of rules) if (/:active/.test(selector)) expect(selector).toMatch(/:active:hover|:hover:active/);
  });

  it('fades → 0.4 s at rest, so the highlight fades out on release or when the pointer leaves; 0.12 s while pressed, so it fades in', () => {
    const rest = bodiesOf((s) => /\.window-button\b/.test(s) && !s.includes(':') && !s.includes('.inactive'));
    expect(rest).toMatch(/transition:[^;]*transform 0?\.4s/);
    expect(rest).toMatch(/transition:[^;]*color 0?\.4s/);
    expect(bodiesOf((s) => /\.window-button::before/.test(s) && !s.includes(':active'))).toMatch(/transition:[^;]*opacity 0?\.4s/);
    expect(bodiesOf((s) => pressed(s) && !s.includes('::before'))).toMatch(/transition(-duration)?:[^;]*0?\.12s/);
    expect(bodiesOf((s) => pressed(s) && s.includes('::before'))).toMatch(/transition(-duration)?:[^;]*0?\.12s/);
  });

  it('inactive group with the pointer away → flat grey: no gradient, the 0.5 px inset hairline and no drop shadow', () => {
    const inactive = bodiesOf((s) => s.includes('.inactive'));
    expect(inactive).toMatch(/background-image: ?none/);
    expect(inactive).toMatch(/box-shadow: ?inset 0 0 0 0?\.5px [^,;]+;/);
  });
});

// plan-cool_slate_light/REQ-11, REQ-12, StartupPage rules: the page always shows the Cool Slate light palette
describe('startupPageHtml style (plan-cool_slate_light)', () => {
  const style = (html: string) => [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((match) => match[1]).join('\n');
  const css = style(startupPageHtml({ kind: 'error', outputLines: ['x'] })).replace(/\s+/g, ' ').toLowerCase();
  const rule = (selector: string) => css.match(new RegExp(`(?:^|[\\s}])${selector.replace('.', '\\.')} \\{([^}]*)\\}`))?.[1] ?? '';

  it('canvas #f3f5f8 and main text #0f172a', () => {
    expect(css).toMatch(/\bbody \{[^}]*background: ?#f3f5f8;[^}]*color: ?#0f172a;/);
  });

  it('top bar #f6f8fb with a 1 px rgba(15, 23, 42, 0.08) line at the bottom', () => {
    expect(rule('.title-bar')).toMatch(/background: ?#f6f8fb/);
    expect(rule('.title-bar')).toMatch(/border-bottom: ?1px solid rgba\(15, ?23, ?42, ?0?\.08\)/);
  });

  it('error text #b81c1c', () => {
    expect(rule('.error')).toMatch(/color: ?#b81c1c/);
  });

  it('indicator in the accent #2563eb on a #e9eef5 track', () => {
    expect(rule('.spinner')).toMatch(/border: ?3px solid #e9eef5/);
    expect(rule('.spinner')).toMatch(/border-top-color: ?#2563eb/);
  });

  it('keyboard focus of a window button is a 2 px #2563eb ring 2 px away', () => {
    expect(css).toMatch(/\.window-button:focus-visible \{[^}]*outline: ?2px solid #2563eb;[^}]*outline-offset: ?2px/);
  });

  it('no colour of the previous light set is left', () => {
    for (const old of ['#f4f1ea', '#efeae0', '#1c1917', '#0065ae', '#e4ded2', '#57534e', '#9f1239', '#fcfaf5', '#67625c', 'rgba(28, 25, 23']) {
      expect(css, old).not.toContain(old);
    }
  });

  it('color-scheme is light', () => {
    expect(startupPageHtml({ kind: 'loading' })).toMatch(/color-scheme[^;"]*light/);
  });
});
