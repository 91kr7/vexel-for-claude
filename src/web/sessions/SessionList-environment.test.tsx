// SessionList, environment chip: plan-windows_native/REQ-63.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SessionState, SessionSummary, SessionUsage } from './live-session-store';
import { SessionList } from './SessionList';

const lastActivity = new Date().toISOString();
const session = (id: string, state: SessionState, extra: Partial<SessionSummary> = {}): SessionSummary => ({
  id,
  folder: `/home/dev/progetti/${id}`,
  label: `label ${id}`,
  state,
  lastActivity,
  ...extra,
});
const usage: SessionUsage = { context: { used: 45_200, window: 200_000 }, tokens: { input: 1, output: 2, cacheWrite: 3, cacheRead: 4 }, cost: { usd: 1.27, incomplete: false } };

const renderList = (sessions: SessionSummary[]) => renderToStaticMarkup(<SessionList sessions={sessions} openSessionId={null} onOpen={() => {}} />);

/** The html of the entry of a session: from its list item to the next one. */
function entryOf(html: string, id: string): string {
  const part = html.split(/(?=<li\b)/).find((p) => p.includes(`title="/home/dev/progetti/${id}"`));
  expect(part, `entry of ${id}`).toBeDefined();
  return part!;
}

/** The elements with the class `mono-chip`: their attributes and text. */
function chipsOf(entry: string): { attributes: string; text: string }[] {
  return [...entry.matchAll(/<(\w+)([^>]*\bclass="[^"]*\bmono-chip\b[^"]*"[^>]*)>([^<]*)<\/\1>/g)].map((m) => ({ attributes: m[2]!, text: m[3]!.trim() }));
}
const titleOf = (attributes: string) => /\stitle="([^"]*)"/.exec(attributes)?.[1];
const environmentChip = (entry: string, environment: string) => chipsOf(entry).find((chip) => chip.text === environment);

describe('SessionList environment chip', () => {
  it.each<[string, SessionState, boolean, string]>([
    ['a hosted working row', 'working', false, 'Windows'],
    ['a hosted idle row', 'idle', false, 'Windows'],
    ['a hosted ended row', 'ended', false, 'Windows'],
    ['an external WSL working row', 'working', true, 'Ubuntu'],
    ['an external WSL needs-input row', 'needs_input', true, 'Ubuntu'],
    ['an external WSL ended row', 'ended', true, 'Ubuntu'],
  ])('shows the environment on %s, with the tooltip "Environment: <environment>"', (_name, state, external, environment) => {
    const entry = entryOf(renderList([session('s', state, { environment, ...(external ? { external: true as const } : {}) })]), 's');
    const chip = environmentChip(entry, environment);
    expect(chip, `chip "${environment}"`).toBeDefined();
    expect(titleOf(chip!.attributes)).toBe(`Environment: ${environment}`);
  });

  it('shows the environment on the hosted needs-input card, also with no usage', () => {
    const entry = entryOf(renderList([session('n', 'needs_input', { environment: 'Windows' })]), 'n');
    expect(entry).toMatch(/class="[^"]*\bsession-card\b/);
    expect(titleOf(environmentChip(entry, 'Windows')?.attributes ?? '')).toBe('Environment: Windows');
  });

  it('places the chip after the percentage and the cost, before the time', () => {
    const entry = entryOf(renderList([session('h', 'working', { environment: 'Ubuntu', external: true, usage })]), 'h');
    const chipAt = entry.search(/>\s*Ubuntu\s*</);
    expect(chipAt).toBeGreaterThan(entry.indexOf('$1.27'));
    expect(chipAt).toBeGreaterThan(entry.indexOf('23%'));
    expect(chipAt).toBeLessThan(entry.search(/class="[^"]*\bsession-entry-time\b/));
  });

  // Linux and macOS backends send no environment: nothing new shows
  it.each<[SessionState, boolean]>([
    ['working', false],
    ['needs_input', false],
    ['ended', false],
    ['idle', true],
    ['needs_input', true],
  ])('shows no environment chip on a %s entry without environment (external: %s)', (state, external) => {
    const entry = entryOf(renderList([session('z', state, external ? { external: true } : {})]), 'z');
    expect(entry).not.toContain('Environment:');
    expect(chipsOf(entry).filter((chip) => chip.text === 'Windows' || chip.text === 'Ubuntu')).toEqual([]);
  });
});
