import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import type { SessionState } from './live-session-store';
import { pageUserShortcutKeys } from '../user-shortcut-keys';
import { SessionView } from './SessionView';

/** The visible text: the tokens tooltip shows only on hover or focus. */
const text = (html: string) =>
  html.replace(/<span[^>]*role="tooltip"[^>]*>(<span[^>]*>(<span[^>]*>[^<]*<\/span>)*<\/span>)*<\/span>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ').trim();
const FOLDER = '/home/dev/progetti/billing-api';
const usage = { context: { used: 45_200, window: 200_000 }, tokens: { input: 1_000, output: 2_000, cacheWrite: 3_000, cacheRead: 4_000 }, cost: { usd: 1.27, incomplete: false } };
const sessionIn = (state: SessionState) => ({ folder: FOLDER, label: 'Etichetta', state, usage });
const render = (state?: SessionState) =>
  renderToStaticMarkup(<SessionView sessionId="s1" session={state ? sessionIn(state) : undefined} onLeaveTerminal={() => {}} />);
const partOf = (html: string, tag: 'header' | 'footer') => html.match(new RegExp(`<${tag}\\b[\\s\\S]*</${tag}>`))?.[0] ?? '';
/** The page runs on `platform` for the rest of the test: Node on macOS reports a Mac platform. */
const pageOn = (platform: string) => {
  vi.stubGlobal('navigator', { platform });
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
};
const accessibleNames = (html: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => m[1]?.match(/\saria-label="([^"]*)"/)?.[1] ?? text(m[2]!));

describe('SessionView', () => {
  // plan-unified_ui/REQ-45, REQ-47: with no repository, the header buttons in this order; "Interrupt" in every state except ended, unknown state included
  it.each<[SessionState | undefined, string[]]>([
    ['working', ['Subagents', 'Search', 'Interrupt', 'More actions']],
    ['needs_input', ['Subagents', 'Search', 'Interrupt', 'More actions']],
    ['idle', ['Subagents', 'Search', 'Interrupt', 'More actions']],
    [undefined, ['Subagents', 'Search', 'Interrupt', 'More actions']],
    ['ended', ['Subagents', 'Search', 'More actions']],
  ])('when the state is %s the header buttons are %j', (state, names) => {
    expect(accessibleNames(partOf(render(state), 'header'))).toEqual(names);
  });

  // plan-terminal_addons/REQ-15: the "Search" tooltip shows its keys
  it('shows the default keys of "Search" in its tooltip', () => {
    pageOn('Linux x86_64');
    expect(render('idle').match(/<button\b[^>]*\saria-label="Search"[^>]*>/)?.[0]).toContain('title="Search (Ctrl+Shift+F)"');
  });

  const resumableIn = (state: SessionState, resumable: boolean) =>
    renderToStaticMarkup(<SessionView sessionId="s1" session={{ ...sessionIn(state), ...(resumable ? { resumable: true } : {}) }} onLeaveTerminal={() => {}} />);

  // plan-unified_ui/REQ-52: "Resume session" in the footer only when the card offers "Resume"
  it('shows "Resume session" only on an ended session that can be resumed', () => {
    expect(accessibleNames(partOf(resumableIn('ended', true), 'footer'))[0]).toBe('Resume session');
    expect(accessibleNames(resumableIn('ended', false))).not.toContain('Resume session');
    expect(accessibleNames(resumableIn('idle', true))).not.toContain('Resume session');
  });

  // plan-settings_dialog/REQ-38: the "Search" tooltip shows the active keys of the row "Search"
  it('shows the user keys of "Search" in its tooltip', () => {
    pageOn('Linux x86_64');
    const store = pageUserShortcutKeys();
    store.set('terminal-search', { code: 'KeyK', modifiers: ['Alt'], character: 'k' });
    try {
      expect(render('idle').match(/<button\b[^>]*\saria-label="Search"[^>]*>/)?.[0]).toContain('title="Search (Alt+K)"');
    } finally {
      store.restoreAll();
    }
  });

  // plan-macos_support/REQ-54: on macOS the "Search" tooltip shows the Mac keys, the default and a user key
  it('shows the Mac keys of "Search" in its tooltip on macOS', () => {
    pageOn('MacIntel');
    const searchTag = () => render('idle').match(/<button\b[^>]*\saria-label="Search"[^>]*>/)?.[0];
    expect(searchTag()).toContain('title="Search (⇧⌘F)"');
    const store = pageUserShortcutKeys();
    store.set('terminal-search', { code: 'KeyK', modifiers: ['Ctrl', 'Meta'], character: 'k' });
    try {
      expect(searchTag()).toContain('title="Search (⌃⌘K)"');
    } finally {
      store.restoreAll();
    }
  });

  // plan-session_activity/REQ-27: the Subagents panel is closed when the view opens
  it('opens with the Subagents panel closed', () => {
    const html = render('idle');
    expect(html.match(/<button\b[^>]*\saria-label="Subagents"[^>]*>/)?.[0]).toContain('aria-expanded="false"');
    expect(html).not.toMatch(/<section\b[^>]*\saria-label="Subagents"/);
  });

  // plan-terminal_addons/REQ-35, REQ-43, plan-session_list_width/REQ-29: the zoom controls show the page size in every state, at the end of the footer
  it.each<SessionState | undefined>(['working', 'needs_input', 'idle', 'ended', undefined])('shows the zoom controls at the end of the footer when the state is %s', (state) => {
    const html = render(state);
    const footer = partOf(html, 'footer');
    expect(partOf(html, 'header')).not.toContain('aria-label="Terminal text size"');
    expect(footer).toContain('aria-label="Terminal text size"');
    expect(accessibleNames(footer).slice(-3)).toEqual(['Smaller text', 'Default text size (13 px)', 'Larger text']);
    expect(text(footer)).toMatch(/13 px$/);
  });

  // plan-session_list_width/REQ-19, REQ-20: the footer under the panel shows the path and the figures; the header shows neither
  it('shows the path and the figures of the session in the footer, after the terminal panel', () => {
    const html = render('idle');
    const footer = partOf(html, 'footer');
    expect(html.indexOf('role="region"')).toBeLessThan(html.indexOf('<footer'));
    expect(text(footer)).toMatch(new RegExp(`^${FOLDER} Context 23% of 200k 10k tokens \\$1\\.27 `));
    expect(text(partOf(html, 'header'))).not.toMatch(new RegExp(`${FOLDER}|Context|tokens|\\$`));
  });

  // SessionView: the search box shows only once the search is opened
  it('does not show the search box before the search is opened', () => {
    expect(render('idle')).not.toContain('role="search"');
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock/REQ-32: the panel is a region named after the folder
  it('names the terminal panel "Terminal: <folder name>", or "Terminal" without a session', () => {
    expect(render('idle')).toMatch(/<[a-z]+\b(?=[^>]*\srole="region")(?=[^>]*\saria-label="Terminal: billing-api")[^>]*>/);
    expect(render()).toMatch(/<[a-z]+\b(?=[^>]*\srole="region")(?=[^>]*\saria-label="Terminal")[^>]*>/);
  });
});
