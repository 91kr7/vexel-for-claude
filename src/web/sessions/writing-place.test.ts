// Tests of plan-unified_ui, batch one-place-to-write: the WritingPlace spec.
import { expect, it } from 'vitest';
import { type HoldFields, writingPlaceOf } from './writing-place';

const REQUEST: HoldFields = { openRequest: { kind: 'question', list: 1, options: [] } };

// plan-unified_ui/REQ-75, REQ-100
it.each<[string, HoldFields | undefined, boolean, 'field' | 'terminal']>([
  ['nothing open', {}, true, 'field'],
  ['a session that the page does not know yet', undefined, true, 'field'],
  ['an open request', REQUEST, true, 'terminal'],
  ['an open panel', { openPanel: true }, true, 'terminal'],
  ['a message that was refused', { sendRefused: true }, true, 'terminal'],
  ['nothing open, in a view with no message field', {}, false, 'terminal'],
])('typed text with %s', (_name, session, hasField, place) => {
  expect(writingPlaceOf(session, hasField)).toBe(place);
});
