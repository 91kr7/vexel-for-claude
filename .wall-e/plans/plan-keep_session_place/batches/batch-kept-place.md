---
batch: kept-place
feature: Place kept while a session waits
closed_req: [REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-11, REQ-12]
depends: []
---

# Batch — Place kept while a session waits

Requirements, with the meaning of "home group" and "waits" → `../requirements.md`.

The idea → a waiting session is in two lists of the saved order: "Needs Input", and its home group, where its id keeps the place. The page already ignores an id that is not in the group it draws.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/web/sessions/next-session-order.ts` | A waiting session that is already in the list of its home group stays there, at its place, and is also in the "Needs Input" list. A session that is not in that list is not added to it. Every other rule stays. | REQ-1, REQ-2, REQ-3, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-11, REQ-12 | — |
| INT-2 | modify | `src/web/sessions/session-order-store.ts` | A move counts its place on the sessions the group shows, without the waiting ones, and puts the session in the full list as in "Place of a move". A move of a waiting session inside its home group does nothing. | REQ-4, REQ-5, REQ-6 | INT-1 |

## Place of a move

The waiting sessions never move by themselves. The moved session goes:

| Place among the shown sessions | Place in the full list |
|--------------------------------|------------------------|
| the one it already has | no change, nothing saved |
| first | before every other id, waiting ones included |
| last | after every other id, waiting ones included |
| any other | right before the shown session that follows it |

Example, B waits: the full list is `A, B, C, D` and the page shows `A, C, D`.

- the user drags A to the end → `B, C, D, A`
- the user drags D between A and C → `A, B, D, C`

## Points to watch

- **Saved order.** The key `ai-client.session-order` and the format of its value do not change: four possible groups, each with a list of ids. So a value saved before this change stays valid, and it must not be thrown away.
- **Who waits** is known from the "Needs Input" list of the same order. The saved value needs no new field.
- Only "Running" and "In Other Terminals" keep a place. "Ended" and "Needs Input" never do.
- A home group whose sessions all wait still has its list in the order. The page does not show that group, as today.
- A session that ends or goes away leaves the list of its home group at once.
- `src/web/sessions/session-order.ts` and `src/web/sessions/SessionList.tsx` need no change.
- One invariant in the spec of `nextSessionOrder` is no longer true: each id in exactly one list. A waiting session can now be in two.

## Notes for the tester

These tests check the old rule and change by design:

- `src/web/sessions/next-session-order.test.ts`
  - "puts a session that comes back to a group at the end, not at its old place"
  - "moves a session that changed group to the end of the target group and keeps the others of the source group in order": the expected value now keeps the waiting session in `running`
  - "lists every current session exactly once and nothing else": its title is no longer true. Its data has no waiting session with a kept place.
- `src/web/sessions/session-order-store.test.ts`
  - "keeps places on activity, appends new sessions and moves group changes to the end"
  - "does not move a session that left the group before the drop": only the expected order changes. The move must still do nothing.
- `e2e/fixed-order.spec.ts` → "a session that changes group goes to the end of the new group, and the order survives a reload": B now comes back between A and C.

These must pass with no change: `e2e/drag-reorder.spec.ts`, `src/web/sessions/session-order.test.ts`, `src/web/sessions/navigation-targets.test.ts`.

Worth a test of its own: a value saved by the previous version, with a session that waits only in the "Needs Input" list, is read and its order applies.

## Human acceptance

In every scenario the sessions are listed from top to bottom.

### Scenario: A session dragged to the end stays last

- REQ → REQ-1, REQ-5
- Given → "Running" shows B, C, A, because the user dragged A to the end
- When → B and then C ask for input, and the user answers each one
- Then → "Running" shows B, C, A

### Scenario: Sessions that wait together come back in their order

- REQ → REQ-2
- Given → "Running" showed A, B, C, D, and now B and C wait
- When → the user answers C first, then B
- Then → "Running" shows A, B, C, D

### Scenario: The group changes while a session waits

- REQ → REQ-3, REQ-10
- Given → "Running" showed A, B, C, and now B waits and A has ended
- When → the user starts a new session N, then answers B
- Then → "Running" shows B, C, N

### Scenario: The user reorders the group while a session waits

- REQ → REQ-4, REQ-5
- Given → "Running" showed A, B, C, D, and now D waits
- When → the user drags A to the end of "Running", then answers D
- Then → "Running" shows B, C, D, A

### Scenario: A drag inside "Needs Input" changes only that group

- REQ → REQ-6
- Given → "Running" showed A, B, C, and now A and B wait
- When → the user drags B above A in "Needs Input", then answers both
- Then → "Running" shows A, B, C

### Scenario: The place survives a reload

- REQ → REQ-7
- Given → "Running" showed A, B, C, and now B waits
- When → the user reloads the page, then answers B
- Then → "Running" shows A, B, C

### Scenario: A session in another terminal keeps its place

- REQ → REQ-8
- Given → "In Other Terminals" showed A, B, C, and now A waits
- When → the user answers A in its terminal
- Then → "In Other Terminals" shows A, B, C

### Scenario: A session that starts to wait goes last in "Needs Input"

- REQ → REQ-9
- Given → "Needs Input" shows C
- When → B, a session of "Running", asks for input
- Then → "Needs Input" shows C, B

### Scenario: A session first seen while it waits goes to the end

- REQ → REQ-11
- Given → B waits, A and C are in "Running", and the user opens Vexel in a browser for the first time
- When → the user answers B
- Then → B is the last of "Running"

### Scenario: A session ends while it waits

- REQ → REQ-12
- Given → "Ended" shows X, and B waits
- When → the user terminates B
- Then → "Ended" shows X, B
