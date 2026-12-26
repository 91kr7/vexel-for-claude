import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SessionUsage } from './live-session-store';
import { SessionFigures, TokensAndCost } from './SessionFigures';

const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const render = (usage?: SessionUsage) => renderToStaticMarkup(<SessionFigures usage={usage} />);

/** The context figure: the element with the tooltip "Context: <used> / <window>". */
const contextOf = (html: string) => elementAt(html, html.search(/<span[^>]*title="Context: /));

/** The tokens figure: the element whose text starts with "<count> tokens". */
const tokensOf = (html: string) => elementAt(html, html.search(/<span[^>]*>[\d.]+[kM]? tokens\b/));

/** The markup without the tokens tooltip, which shows only on hover or focus. */
function withoutTooltip(html: string): string {
  const tooltip = elementAt(html, html.search(/<span[^>]*role="tooltip"/));
  return tooltip ? html.replace(tooltip, '') : html;
}

/** The whole `span` element that starts at `start`. */
function elementAt(html: string, start: number): string | undefined {
  if (start < 0) return undefined;
  let depth = 0;
  const pattern = /<(\/?)span\b[^>]*>/g;
  pattern.lastIndex = start;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(html))) {
    depth += match[1] ? -1 : 1;
    if (depth === 0) return html.slice(start, match.index + match[0].length);
  }
  return undefined;
}

describe('SessionFigures, context', () => {
  // plan-unified_ui/REQ-53, plan-session_usage/REQ-2, REQ-4, REQ-5, REQ-11: the percentage and the window, the used context in the tooltip
  it.each([
    [45_200, 200_000, 'Context 23% of 200k', 'Context: 45.2k / 200k'],
    [300_000, 1_000_000, 'Context 30% of 1M', 'Context: 300k / 1M'],
    [260_000, 200_000, 'Context 130% of 200k', 'Context: 260k / 200k'],
  ])('shows %d used tokens of %d as "%s"', (used, window, shown, tooltip) => {
    const context = contextOf(render({ context: { used, window } }))!;
    expect(text(context)).toBe(shown);
    expect(context.slice(0, context.indexOf('>'))).toContain(`title="${tooltip}"`);
  });

  // plan-session_usage/REQ-8, plan-session_list_width/REQ-24: normal below 70 %, warning from 70 %, error from 90 %
  it.each([
    [138_000, 'usage-normal'],
    [140_000, 'usage-warning'],
    [180_000, 'usage-error'],
  ])('gives %d used tokens of 200k the level %s', (used, level) => {
    const context = contextOf(render({ context: { used, window: 200_000 } }))!;
    expect(new Set(context.match(/\busage-\w+/g))).toEqual(new Set([level]));
  });

  // plan-session_usage/REQ-9, plan-session_list_width/REQ-26: no usage.context → no figure, never "0%"
  it.each([
    ['no usage', undefined],
    ['usage with no context', {}],
  ])('shows no context with %s', (_name, usage) => {
    const html = render(usage);
    expect(text(html)).not.toContain('Context');
    expect(text(html)).not.toMatch(/\b0%/);
  });
});

describe('SessionFigures, tokens', () => {
  const tokens = (input: number, output: number, cacheWrite: number, cacheRead: number) => ({ input, output, cacheWrite, cacheRead });

  // plan-session_usage/REQ-13, REQ-11, plan-session_list_width/REQ-20: the total of the four parts, in short form, followed by "tokens"
  it.each([
    [tokens(12_000, 38_000, 250_000, 1_000_000), '1.3M tokens'],
    [tokens(200, 15_000, 10_000, 20_000), '45.2k tokens'],
    [tokens(100, 200, 300, 350), '950 tokens'],
  ])('shows %o as "%s"', (totals, shown) => {
    const figure = tokensOf(render({ tokens: totals }));
    expect(figure).toBeDefined();
    expect(text(withoutTooltip(figure!))).toBe(shown);
  });

  // plan-session_list_width/REQ-23: the figure is focusable with the keyboard
  it('makes the figure focusable', () => {
    const figure = tokensOf(render({ tokens: tokens(1, 2, 3, 4) }))!;
    expect(figure.slice(0, figure.indexOf('>'))).toMatch(/\stabindex="0"/);
  });

  // plan-session_list_width/REQ-23: the tooltip, the description of the figure, holds the four parts in short form
  it('describes the figure with a tooltip of the four parts', () => {
    const chip = tokensOf(render({ tokens: tokens(12_000, 38_000, 250_000, 1_000_000) }))!;
    const tooltip = elementAt(chip, chip.search(/<span[^>]*role="tooltip"/));
    expect(tooltip).toBeDefined();
    expect(text(tooltip!)).toBe('Input 12k Output 38k Cache write 250k Cache read 1M');
    const id = /\sid="([^"]*)"/.exec(tooltip!)?.[1];
    expect(id).toBeTruthy();
    expect(chip.slice(0, chip.indexOf('>'))).toContain(`aria-describedby="${id}"`);
  });

  // plan-session_usage/REQ-18, plan-session_list_width/REQ-26: no usage.tokens → no figure, never "0 tokens"
  it.each([
    ['no usage', undefined],
    ['usage with no tokens', {}],
    ['usage with only the context', { context: { used: 45_200, window: 200_000 } }],
  ])('shows no tokens with %s', (_name, usage) => {
    expect(text(render(usage))).not.toMatch(/\btokens\b/);
  });
});

describe('TokensAndCost, the row of the phone menu', () => {
  const usage: SessionUsage = { tokens: { input: 1_000, output: 2_000, cacheWrite: 3_000, cacheRead: 4_000 }, cost: { usd: 1.27, incomplete: true } };

  // plan-unified_ui/REQ-50: the total of the tokens and the cost, with its "incomplete" mark; only what is known
  it.each<[string, SessionUsage, string]>([
    ['both figures', usage, '10k · $1.27 incomplete'],
    ['the tokens only', { tokens: usage.tokens! }, '10k'],
    ['the cost only', { cost: usage.cost! }, '$1.27 incomplete'],
  ])('shows %s', (_name, given, shown) => {
    expect(text(renderToStaticMarkup(<TokensAndCost usage={given} />))).toBe(shown);
  });
});
