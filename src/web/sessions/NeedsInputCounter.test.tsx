import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SessionState, SessionSummary } from './live-session-store';
import { NeedsInputCounter, countNeedsInput } from './NeedsInputCounter';

const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

const sessionsIn = (states: SessionState[]): SessionSummary[] =>
  states.map((state, i) => ({ id: `s${i}`, folder: `/p/s${i}`, label: `s${i}`, state, lastActivity: '2026-11-05T10:00:00.000Z' }));

const renderCounter = (states: SessionState[]) => renderToStaticMarkup(<NeedsInputCounter sessions={sessionsIn(states)} />);
/** The first element whose opening tag matches `opening`, with balanced nested tags of the same name. */
function element(html: string, opening: RegExp): { attributes: string; inner: string } | null {
  const start = html.match(opening);
  if (!start || start.index === undefined) return null;
  const [tag, name = '', attributes = ''] = start;
  if (tag.endsWith('/>')) return { attributes, inner: '' };
  const tags = new RegExp(`<(/?)${name}\\b[^>]*>`, 'g');
  tags.lastIndex = start.index + tag.length;
  for (let depth = 1, m = tags.exec(html); m; m = tags.exec(html)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return { attributes, inner: html.slice(start.index + tag.length, m.index) };
  }
  return null;
}

const statusElement = (html: string) => element(html, /<(\w+)([^>]*\srole="status"[^>]*)\/?>/);
const statusInner = (html: string) => statusElement(html)?.inner ?? '';

describe('countNeedsInput', () => {
  // NeedsInputCounter contract: countNeedsInput gives the number of sessions in needs_input
  it.each<[SessionState[], number]>([
    [[], 0],
    [['working', 'idle', 'ended'], 0],
    [['needs_input'], 1],
    [['needs_input', 'working', 'needs_input', 'ended', 'idle'], 2],
  ])('counts the sessions in needs_input among %j', (states, expected) => {
    expect(countNeedsInput(sessionsIn(states))).toBe(expected);
  });
});

describe('NeedsInputCounter', () => {
  // NeedsInputCounter "Shows": the count for assistive technology
  it.each<[SessionState[], string]>([
    [['needs_input', 'idle'], '1 needs input'],
    [['needs_input', 'working', 'needs_input', 'ended', 'idle'], '2 need input'],
  ])('says in the role="status" element how many of %j need input', (states, text) => {
    expect(textOf(statusInner(renderCounter(states)))).toBe(text);
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock/REQ-11: the status element stays present at zero, so a new count is announced
  it('keeps an empty role="status" element when N = 0', () => {
    for (const states of [[], ['working', 'idle', 'ended']] as SessionState[][]) {
      const html = renderCounter(states);
      expect(statusElement(html), html).not.toBeNull();
      expect(textOf(statusInner(html)), html).toBe('');
      expect(statusInner(html), html).toBe('');
    }
  });
});
