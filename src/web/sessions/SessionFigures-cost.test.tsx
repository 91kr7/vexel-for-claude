import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SessionUsage } from './live-session-store';
import { SessionFigures } from './SessionFigures';

const INCOMPLETE = 'Incomplete: the price of a model is unknown';
const COST_TOOLTIP = 'Estimated cost at API list prices';
const decode = (html: string) => html.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const text = (html: string) => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const render = (usage?: SessionUsage) => renderToStaticMarkup(<SessionFigures usage={usage} />);

const tokens = { input: 1_000, output: 2_000, cacheWrite: 3_000, cacheRead: 4_000 };
const priced = (usd: number | undefined, incomplete = false): SessionUsage => ({ tokens, cost: { ...(usd === undefined ? {} : { usd }), incomplete } });

const attribute = (attributes: string, name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(attributes)?.[1];
/** The cost, the last figure: from the element with the cost label as its tooltip to the end. */
const costOf = (html: string) => {
  const start = html.search(new RegExp(`<span[^>]*title="${COST_TOOLTIP}"`));
  return start < 0 ? undefined : html.slice(start);
};

describe('SessionFigures, cost', () => {
  // plan-session_usage/REQ-23, REQ-32, plan-session_list_width/REQ-20 (assumption "Cost label"): the amount, the label as tooltip
  it.each([
    [1.27, '$1.27'],
    [0.85, '$0.85'],
    [12, '$12.00'],
    [0.004, '<$0.01'],
  ])('shows %d as "%s" with the tooltip "Estimated cost at API list prices"', (usd, shown) => {
    const cost = costOf(render(priced(usd)));
    expect(cost).toBeDefined();
    expect(text(cost!)).toBe(shown);
  });

  // plan-session_list_width, assumption "Cost label": the label is a tooltip, not text
  it('does not show the cost label as text', () => {
    expect(text(render(priced(1.27)))).not.toMatch(/estimate/i);
  });

  // plan-session_usage/REQ-30: the word "incomplete" after the amount, with its tooltip and accessible name
  it('adds "incomplete" to an incomplete cost', () => {
    const cost = costOf(render(priced(1.27, true)))!;
    expect(text(cost)).toBe('$1.27 incomplete');
    const word = /<span([^>]*)>\s*incomplete\s*<\/span>/.exec(cost);
    expect(word).not.toBeNull();
    expect(attribute(word![1]!, 'title')).toBe(INCOMPLETE);
    expect(attribute(word![1]!, 'aria-label')).toBe(INCOMPLETE);
  });

  // plan-session_usage/REQ-30: no known price at all → "—" with the mark
  it('shows "—" with "incomplete" when no price is known', () => {
    expect(text(costOf(render(priced(undefined, true)))!)).toBe('— incomplete');
  });

  // plan-session_usage/REQ-30: a complete cost has no mark
  it('shows no mark on a complete cost', () => {
    const html = render(priced(1.27));
    expect(text(costOf(html)!)).not.toContain('incomplete');
    expect(html).not.toContain(INCOMPLETE);
  });

  // plan-session_usage/REQ-33, plan-session_list_width/REQ-26: no usage.cost → no figure, never "$0.00"
  it.each<[string, SessionUsage | undefined]>([
    ['no usage', undefined],
    ['usage with no cost', {}],
    ['usage with the context only', { context: { used: 45_200, window: 200_000 } }],
  ])('shows no cost with %s', (_name, usage) => {
    const html = render(usage);
    expect(costOf(html)).toBeUndefined();
    expect(text(html)).not.toContain('$');
  });
});
