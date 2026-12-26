import type { SessionSummary } from './live-session-store';
import { countMatching } from './session-filter';

export function countNeedsInput(sessions: readonly SessionSummary[]): number {
  return countMatching(sessions, 'needs-input');
}

interface NeedsInputCounterProps {
  sessions: readonly SessionSummary[];
}

/** For assistive technology only: a filter button cannot announce that its count changes. */
export function NeedsInputCounter({ sessions }: NeedsInputCounterProps) {
  const count = countNeedsInput(sessions);
  return (
    <span className="visually-hidden" role="status">
      {count > 0 && (count === 1 ? '1 needs input' : `${count} need input`)}
    </span>
  );
}
