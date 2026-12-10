---
module: wsl
component: WslHookRelay
type: backend service
---

# WslHookRelay

**Purpose** → brings the hook events of the hosted WSL sessions to the backend, through one `wsl.exe` process per distribution that the backend starts.

## Contract

- `new WslHookRelay({ relayDir, deliver, spawn?, keepAlive?, restartDelayMs? })`
  - `deliver(sessionId, event)` → called for each event, in the order the hooks wrote them.
  - `spawn(args)` → starts `wsl.exe` with `args`. Default: a hidden `wsl.exe` process, stdout read, stderr ignored.
  - `keepAlive(distribution) → Promise<boolean>` → asked after a relay ends. Default: always `false`.
  - `restartDelayMs` → wait before `keepAlive` is asked. Default: 1000.
- `ensure(distribution)` → starts the relay of `distribution` unless it runs or the relay object is stopped.
  - the relay → `wsl.exe --distribution <d> --exec sh -c <relay script> sh <relayDir>`.
  - the relay script creates `<relayDir>/events` and, every 0.25 s, prints each `*.event` file (oldest name first) as `<file name> <byte count>\n` followed by the file content, then removes the file. Every 20 rounds it prints an empty line.
- `isRunning(distribution) → boolean` → a relay of that distribution runs.
- `stop()` → ends every relay process and starts none later.

Frames:

```
each line "<name> <bytes>" followed by <bytes> bytes:
  name is "<digits>.<digits>.<session id>.event" and the bytes are JSON with a string hook_event_name
    → deliver(<session id>, <parsed JSON>)
  else → skipped
an empty or malformed line → skipped
a frame split across chunks → waits for the rest
```

- a relay that ends (process closed or failed) → after `restartDelayMs`, `keepAlive(distribution)`; `true` → `ensure(distribution)`. Never after `stop()`.

## Rules and invariants

- No program in WSL connects to Windows: the events travel on the stdout of a process that the backend started.
- The relay starts only when `ensure` is called; it never starts a distribution by itself.
- The empty lines make the relay end soon after its reader is gone, so no relay is left in a distribution.

## Dependencies

- WslSessionLaunch (writes the event files)
- SessionStateTracker (module sessions), through `deliver`

## Requirements served

- `plan-windows_native/REQ-69`, `plan-windows_native/REQ-86`
