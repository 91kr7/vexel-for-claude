---
module: remote
component: WakeSignal
type: frontend service
---

# WakeSignal

**Purpose** → tells the live connections of a remote page that they may be dead, for example after the iPhone was locked.

## Contract

- `onWake(listener) → unsubscribe` → `listener()` at each wake signal.
- `wake()` → fires the signal at once. ReachCheck calls it when the PC answers again.
- `useWakeSignal(kind)` → React hook. It watches the page while it is mounted and `kind` is `remote`. The signal fires at once when:
  - the page becomes visible after at least 5 seconds hidden.
  - the browser restores the page from its cache.
  - the network returns.

## Rules and invariants

- `kind` `local` or `null` → `useWakeSignal` never fires the signal.
- two causes close together can fire the signal twice. The listeners must accept this.
- the signal checks no connection and no login.

## Dependencies

- useAccessKind (`AccessKind`)

## Requirements served

- `plan-remote_access/REQ-35`, `plan-remote_access/REQ-36`
- `plan-android_install/REQ-16`
