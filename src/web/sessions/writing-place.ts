import type { SessionSummary } from './live-session-store';

export type WritingPlace = 'field' | 'terminal';

export type HoldFields = Pick<SessionSummary, 'openRequest' | 'openPanel' | 'sendRefused'>;

/** Whether Claude waits for an answer or shows a panel, as far as the page knows. */
export function isHeld(session: HoldFields | undefined): boolean {
  return session?.openRequest !== undefined || session?.openPanel === true || session?.sendRefused === true;
}

/** Where typed text goes. `hasField`: the view shows the message field. */
export function writingPlaceOf(session: HoldFields | undefined, hasField: boolean): WritingPlace {
  return hasField && !isHeld(session) ? 'field' : 'terminal';
}
