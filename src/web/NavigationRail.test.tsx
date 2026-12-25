// @vitest-environment jsdom
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { NavigationRail } from './NavigationRail';

const textOf = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const noop = () => {};

const renderRail = (needsInputCount: number, shownView?: 'sessions' | 'projects') =>
  renderToStaticMarkup(
    <NavigationRail needsInputCount={needsInputCount} onNewSession={noop} onShowSessions={noop} onShowProjects={noop} onResume={noop} shownView={shownView} />,
  );

interface Button {
  attributes: string;
  html: string;
}

const buttons = (html: string): Button[] =>
  [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({ attributes: m[1] ?? '', html: m[2] ?? '' }));

/** Accessible name of a button: aria-label, else its text without aria-hidden subtrees. */
function nameOf(button: Button): string {
  const label = button.attributes.match(/aria-label="([^"]*)"/)?.[1];
  if (label !== undefined) return label;
  let html = button.html;
  for (let previous = ''; previous !== html; ) {
    previous = html;
    html = html.replace(/<(\w+)\b[^>]*aria-hidden="true"[^>]*>(?:(?!<\1\b)[\s\S])*?<\/\1>/, '');
  }
  return textOf(html);
}

const byName = (html: string, name: string) => buttons(html).filter((b) => nameOf(b) === name);
const badgeOf = (button: Button) => button.html.match(/<(\w+)([^>]*class="[^"]*\bnav-rail-badge\b[^"]*"[^>]*)>([\s\S]*?)<\/\1>/);

describe('NavigationRail', () => {
  // NavigationRail "Description": a nav labelled "Main Navigation"
  it('is a nav labelled "Main Navigation"', () => {
    expect(renderRail(0)).toMatch(/^<nav\b[^>]*aria-label="Main Navigation"/);
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-14, REQ-17, plan-recent_projects/REQ-1, plan-settings_dialog/REQ-1: no logo, then the buttons in order, "Settings" last
  it('shows no logo and the buttons "New Claude Code Session", "Sessions", "Projects", "Resume" and "Settings", in this order', () => {
    const html = renderRail(0);
    expect(html).not.toMatch(/role="img"/);
    expect(html).not.toContain('Vexel');
    expect(buttons(html).map(nameOf)).toEqual(['New Claude Code Session', 'Sessions', 'Projects', 'Resume', 'Settings']);
  });

  // plan-remote_access/REQ-32: "Log Out" only with onLogOut, directly above "Settings"
  it('shows "Log Out" above "Settings" when it gets onLogOut, and a click calls it', () => {
    const onLogOut = vi.fn();
    const host = document.createElement('div');
    const root = createRoot(host);
    flushSync(() =>
      root.render(<NavigationRail needsInputCount={0} onNewSession={noop} onShowSessions={noop} onShowProjects={noop} onResume={noop} onLogOut={onLogOut} />),
    );
    expect(buttons(host.innerHTML).map(nameOf)).toEqual(['New Claude Code Session', 'Sessions', 'Projects', 'Resume', 'Log Out', 'Settings']);
    host.querySelector<HTMLButtonElement>('button[aria-label="Log Out"]')!.click();
    expect(onLogOut).toHaveBeenCalledTimes(1);
    root.unmount();
  });

  // plan-settings_dialog/REQ-1, REQ-3: "Settings" is a rail button that opens a dialog, never the active destination
  it('shows "Settings" as a rail button with aria-haspopup="dialog" and never aria-current', () => {
    for (const view of ['sessions', 'projects'] as const) {
      const settings = byName(renderRail(2, view), 'Settings');
      expect(settings).toHaveLength(1);
      expect(settings[0]?.attributes).toMatch(/class="vx-rail-btn"/);
      expect(settings[0]?.attributes).toMatch(/aria-haspopup="dialog"/);
      expect(settings[0]?.attributes).not.toMatch(/aria-current/);
    }
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-17: a divider between "New Claude Code Session" and "Sessions"
  it('places an element between "New Claude Code Session" and "Sessions"', () => {
    const html = renderRail(0);
    const between = html.slice(html.indexOf('</button>') + '</button>'.length, html.indexOf('<button', html.indexOf('</button>')));
    expect(between).toMatch(/^<\w+\b[^>]*>/);
  });

  // NavigationRail rules: the icons are decorative
  it('hides every icon of the buttons from assistive technology', () => {
    for (const button of buttons(renderRail(3))) {
      const svgs = [...button.html.matchAll(/<svg\b[^>]*>/g)].map((m) => m[0]);
      expect(svgs.length, nameOf(button)).toBeGreaterThan(0);
      for (const svg of svgs) expect(svg, nameOf(button)).toContain('aria-hidden="true"');
    }
  });

  // NavigationRail "Shows": only the button of shownView has aria-current="page"; default sessions
  it.each([
    [0, undefined, 'Sessions'],
    [4, 'sessions', 'Sessions'],
    [0, 'projects', 'Projects'],
    [4, 'projects', 'Projects'],
  ] as const)('with %i sessions needing input and shownView %s, marks only "%s" as the current page', (count, shownView, current) => {
    const html = renderRail(count, shownView);
    for (const name of ['New Claude Code Session', 'Sessions', 'Projects', 'Resume']) {
      const attributes = byName(html, name)[0]?.attributes;
      if (name === current) expect(attributes, name).toMatch(/aria-current="page"/);
      else expect(attributes, name).not.toMatch(/aria-current/);
    }
  });

  // plan-recent_projects/REQ-1, REQ-2: a click on "Projects" calls onShowProjects
  it('calls onShowProjects on a click of "Projects", and only it', () => {
    const calls: string[] = [];
    const element = NavigationRail({
      needsInputCount: 0,
      onNewSession: () => calls.push('new'),
      onShowSessions: () => calls.push('sessions'),
      onShowProjects: () => calls.push('projects'),
      onResume: () => calls.push('resume'),
    });
    const find = (node: unknown): { props: { onClick?: () => void } } | undefined => {
      if (!node || typeof node !== 'object') return undefined;
      if (Array.isArray(node)) {
        for (const child of node) {
          const found = find(child);
          if (found) return found;
        }
        return undefined;
      }
      const props = (node as { props?: Record<string, unknown> }).props;
      if (props?.['aria-label'] === 'Projects') return node as { props: { onClick?: () => void } };
      return find(props?.children);
    };
    find(element)?.props.onClick?.();
    expect(calls).toEqual(['projects']);
  });

  // plan-settings_dialog/REQ-4, NavigationRail "Actions": a click on "Settings" calls onOpenSettings, and only it
  it('calls onOpenSettings on a click of "Settings", and only it', () => {
    const calls: string[] = [];
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    flushSync(() =>
      root.render(
        <NavigationRail
          needsInputCount={0}
          onNewSession={() => calls.push('new')}
          onShowSessions={() => calls.push('sessions')}
          onShowProjects={() => calls.push('projects')}
          onResume={() => calls.push('resume')}
          onOpenSettings={() => calls.push('settings')}
        />,
      ),
    );
    flushSync(() => host.querySelector<HTMLButtonElement>('button[aria-label="Settings"]')?.click());
    expect(calls).toEqual(['settings']);
    flushSync(() => root.unmount());
    host.remove();
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock/REQ-9: the badge shows the number on "Sessions"
  it.each([1, 3, 12])('shows the badge %i on "Sessions", hidden from assistive technology', (count) => {
    const sessions = byName(renderRail(count), 'Sessions');
    expect(sessions, 'the accessible name stays "Sessions"').toHaveLength(1);
    const badge = badgeOf(sessions[0]!);
    expect(badge).not.toBeNull();
    expect(textOf(badge?.[3] ?? '')).toBe(String(count));
    expect(badge?.[2]).toContain('aria-hidden="true"');
  });

  // NavigationRail "Shows": the badge on "Sessions" in both views
  it('keeps the badge on "Sessions" when the projects view is shown', () => {
    const html = renderRail(2, 'projects');
    const badge = badgeOf(byName(html, 'Sessions')[0]!);
    expect(textOf(badge?.[3] ?? '')).toBe('2');
    expect(badgeOf(byName(html, 'Projects')[0]!)).toBeNull();
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock/REQ-9: hidden at zero
  it('shows no badge and no number when no session needs input', () => {
    const html = renderRail(0);
    expect(html).not.toMatch(/\bnav-rail-badge\b/);
    expect(textOf(html)).not.toMatch(/\d/);
  });

  // plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-18: no visible label; the tooltip holds the name, hidden from assistive technology
  it.each(['New Claude Code Session', 'Sessions', 'Projects', 'Resume', 'Settings'])('"%s" has no visible label and its name in a hidden tooltip', (name) => {
    const button = byName(renderRail(0), name)[0];
    expect(button, name).toBeDefined();
    let visible = button?.html ?? '';
    for (let previous = ''; previous !== visible; ) {
      previous = visible;
      visible = visible.replace(/<(\w+)\b[^>]*aria-hidden="true"[^>]*>(?:(?!<\1\b)[\s\S])*?<\/\1>/, '');
    }
    expect(textOf(visible)).toBe('');
    // plan-settings_dialog/REQ-3: the "Settings" tooltip also shows the settings shortcut
    const tooltip = name === 'Settings' ? 'Settings (Alt+S)' : name;
    expect(textOf(button?.html ?? '')).toBe(tooltip);
    expect(button?.html).toMatch(new RegExp(`<\\w+\\b[^>]*aria-hidden="true"[^>]*>${tooltip.replace(/[()+]/g, '\\$&')}</`));
  });
});
