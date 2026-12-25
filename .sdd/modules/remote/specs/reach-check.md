---
module: remote
component: ReachCheck
type: frontend service
---

# ReachCheck

**Purpose** → tells the installed app whether the PC answers.

## Contract

- `checkReach() → Promise<boolean | undefined>` → one request to AccessKindRoute.
  - any HTTP answer, `401` included → `true`.
  - a network error, or no answer within 5 seconds → `false`.
  - the page was hidden, or the checks ended, during the request → `undefined`. This check counts for nothing.
- `useReachCheck(active) → boolean` → React hook. `true` while the PC cannot be reached. With `active` `true` and the page visible, it checks at once and then every 10 seconds. A page that becomes visible checks at once.
- `showUnreachable()` → the PC counts as not reachable from now, with no wait for a second failure.

The PC counts as not reachable after two failures in a row. The first answer ends this state, and calls `wake()` of WakeSignal, so the live connections open again.

## Rules and invariants

- checks never overlap. A call during a check gets the result of that check.
- a page that becomes visible starts the count of the failures again.
- `active` `false`, or the page goes → no check, and the state is "reachable".

## Dependencies

- AccessKindRoute, WakeSignal

## Requirements served

- `plan-android_install/REQ-14`, `plan-android_install/REQ-15`, `plan-android_install/REQ-16`
