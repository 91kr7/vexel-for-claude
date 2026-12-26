import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SessionHeader } from './SessionHeader';

const decode = (html: string) => html.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const text = (html: string) => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const session = { folder: '/home/dev/progetti/negozio', label: 'Aggiungi il carrello', state: 'needs_input' as const };
const usage = {
  context: { used: 45_200, window: 200_000 },
  tokens: { input: 1_000, output: 2_000, cacheWrite: 3_000, cacheRead: 4_000 },
  cost: { usd: 1.27, incomplete: false },
};
const actions = <button type="button">Azione</button>;

describe('SessionHeader', () => {
  // plan-unified_ui/REQ-45: name, state, label, the leading actions, the notice, the actions and the menu, in this order
  it('shows the folder name as h2, the state, the label, the right group and the menu, in this order', () => {
    const html = renderToStaticMarkup(
      <SessionHeader
        session={session}
        leadingActions={<button type="button">Cerca</button>}
        actions={actions}
        notice={<span>Avviso</span>}
        menu={<button type="button">Menu</button>}
      />,
    );
    expect(html).toMatch(/<h2[^>]*>\s*negozio\s*<\/h2>/);
    expect(text(html)).toBe('negozio Needs Input Aggiungi il carrello Cerca Avviso Azione Menu');
  });

  // plan-unified_ui/REQ-46: in the phone layout back, state, name and the context percentage; the label is in the menu
  it('in the phone layout shows "Back to the List" and the context percentage, and no label', () => {
    const phone = (summary: Parameters<typeof SessionHeader>[0]['session']) =>
      renderToStaticMarkup(<SessionHeader session={summary} actions={actions} menu={<button type="button">Menu</button>} onBackToList={() => {}} />);
    const html = phone({ ...session, usage });
    expect(html.indexOf('aria-label="Back to the List"')).toBeGreaterThan(-1);
    expect(html.indexOf('aria-label="Back to the List"')).toBeLessThan(html.indexOf('<h2'));
    expect(text(html)).toBe('negozio Needs Input Context 23% Azione Menu');
    expect(text(phone(session))).toBe('negozio Needs Input Azione Menu');
    expect(phone(undefined)).toContain('aria-label="Back to the List"');
  });

  // SessionHeader "Shows": without a session, the leading actions still show, before the notice and the actions
  it('without a session still shows the leading actions, the notice and the actions', () => {
    const html = renderToStaticMarkup(<SessionHeader leadingActions={<button type="button">Cerca</button>} actions={actions} notice={<span>Avviso</span>} />);
    expect(text(html)).toBe('Cerca Avviso Azione');
  });

  // plan-session_list_width/REQ-15: no "/", no path and no figures, even when the session has usage
  it('shows no "/", no path and no usage figures', () => {
    const html = renderToStaticMarkup(<SessionHeader session={{ ...session, usage }} actions={actions} />);
    expect(text(html)).toBe('negozio Needs Input Aggiungi il carrello Azione');
    expect(html).not.toContain(session.folder);
    expect(text(html)).not.toMatch(/Context|tokens|\$/);
  });

  // SessionHeader "Shows": the tooltip of the h2 is the folder name
  it('gives the folder name its full text as tooltip', () => {
    const long = { ...session, folder: `/home/progetti/${'fine'.repeat(30)}` };
    const html = renderToStaticMarkup(<SessionHeader session={long} actions={actions} />);
    expect(html).toMatch(new RegExp(`<h2[^>]*title="${'fine'.repeat(30)}"`));
  });

  // plan-session_list_width/REQ-18: the label is reachable with Tab
  it('makes the label focusable with the keyboard', () => {
    const html = renderToStaticMarkup(<SessionHeader session={session} actions={actions} />);
    const focusable = [...html.matchAll(/<span\b[^>]*\stabindex="0"[^>]*>/g)].map((match) => text(html.slice(match.index)));
    expect(focusable).toHaveLength(1);
    expect(focusable[0]).toMatch(/^Aggiungi il carrello/);
  });

  // SessionHeader "Shows": pointer away and focus elsewhere → no tooltip
  it('shows no tooltip of the line before hover or focus', () => {
    expect(renderToStaticMarkup(<SessionHeader session={session} actions={actions} />)).not.toContain('role="tooltip"');
  });

  // SessionHeader props: `line` replaces the label
  it('shows the given line in place of the label', () => {
    const html = renderToStaticMarkup(<SessionHeader session={session} actions={actions} line="Riga data" />);
    expect(text(html)).toBe('negozio Needs Input Riga data Azione');
  });

  // SessionHeader "Shows": no line chip when the text is empty
  it('shows no line chip when the line is empty', () => {
    const html = renderToStaticMarkup(<SessionHeader session={{ ...session, label: '' }} actions={actions} />);
    expect(html).not.toContain('tabindex=');
    expect(text(html)).toBe('negozio Needs Input Azione');
  });

  // SessionHeader "Shows": without a session, only the notice and the actions
  it('without a session shows no h2 or state pill, but still the notice and the actions', () => {
    const html = renderToStaticMarkup(<SessionHeader actions={actions} notice={<span>Avviso</span>} />);
    expect(html).not.toContain('<h2');
    expect(html).not.toContain('Needs Input');
    expect(text(html)).toBe('Avviso Azione');
  });
});
