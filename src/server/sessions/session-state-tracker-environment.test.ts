// SessionStateTracker, environment of the hosted sessions: plan-windows_native/REQ-63.
import { describe, expect, it } from 'vitest';
import { SessionStateTracker, type SessionSummary } from './session-state-tracker.js';

function trackOne(tracker: SessionStateTracker, id: string): () => void {
  let onExit: () => void = () => {};
  tracker.track({ id, cwd: `/projects/${id}`, onExit: (listener: () => void) => void (onExit = listener) } as never);
  return () => onExit();
}

describe('SessionStateTracker environment', () => {
  it('gives the environment on every summary, through every state', () => {
    const tracker = new SessionStateTracker({ environment: 'Windows' });
    const summaries: SessionSummary[] = [];
    tracker.onChange((summary: SessionSummary) => summaries.push(summary));
    const exit = trackOne(tracker, 'h1');
    expect(tracker.get('h1')?.environment).toBe('Windows');
    tracker.applyHookEvent('h1', { hook_event_name: 'UserPromptSubmit', prompt: 'Fix it' });
    expect(tracker.get('h1')?.environment).toBe('Windows');
    exit();
    expect(tracker.get('h1')).toMatchObject({ state: 'ended', environment: 'Windows' });
    expect(tracker.list().every((s) => s.environment === 'Windows')).toBe(true);
    expect(summaries.length).toBeGreaterThan(0);
    expect(summaries.every((s) => s.environment === 'Windows')).toBe(true);
  });

  it('has no environment field without the option', () => {
    const tracker = new SessionStateTracker();
    trackOne(tracker, 'h1');
    expect(tracker.get('h1')).not.toHaveProperty('environment');
  });
});
