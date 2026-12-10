---
module: processes
component: ProcessTerminator
type: backend service
---

# ProcessTerminator

**Purpose** → ends one listed process after checking that its PID still names the listed process, and reports how it went.

## Contract

- `new ProcessTerminator({ reader, registry, ownPid, appName, signal?, requestShutdown?, platform?, endTimeoutMs?, sessionEndTimeoutMs?, pollMs? })`
  - `registry` gives `list()` of the hosted sessions (`pid`, `exited`, `stop()`, `onExit(listener)`).
  - `reader.readListeningPorts` → optional; without it no server has a port.
  - `requestShutdown(port) → Promise<boolean>` → default: `POST http://127.0.0.1:<port>/api/server/shutdown` with a 3 s limit; `true` on a `2xx` answer, else `false`. `platform` default the server's platform.
  - `signal(pid, name)` → default `process.kill`. `endTimeoutMs` default 5000, `sessionEndTimeoutMs` default 7000, `pollMs` default 100.
- `terminate(pid, startedAt) → Promise<{ outcome, afterAnswer? }>`, `outcome` one of `ended`, `gone`, `running`, `not_allowed`.

```
facts = reader.readProcesses()                      // a fresh read
if no fact has pid, or its startedAt ≠ startedAt,
   or classifyProcesses(facts) gives pid no kind     → gone, no signal
port = on Windows, for kind app-server or test-server: the first listening port of pid; else none
else if pid = ownPid and no port                    → ended, afterAnswer = signal(ownPid, SIGTERM)
else if pid = ownPid                                → ended, afterAnswer = requestShutdown(port),
                                                       then signal(ownPid, SIGTERM) when it gives false
else if a running registry session has pid          → session.stop(), wait for its exit up to sessionEndTimeoutMs
                                                       → exited: ended; else running
else if port and requestShutdown(port) gives true  → the end check below, with no signal
else signal(pid, SIGTERM)
   EPERM                                            → not_allowed
   ESRCH                                            → ended
   then every pollMs: reader.isRunning(pid, startTicks)
   false within endTimeoutMs                        → ended
   still true at endTimeoutMs                       → running
```

- a pid that is not an integer ≥ 1 → `gone`, no read and no signal.
- `afterAnswer` → only for the current instance. `terminate` itself sends nothing to `ownPid`.

## Rules and invariants

- On Windows, Node ends a process at once on `SIGTERM`: a server with a port gets the shutdown request instead, so it stops its sessions as on Linux. With no port, or a refused request, it gets `SIGTERM`.
- One signal only: `SIGTERM` to the confirmed PID. Never `SIGKILL`, never a process group (`-pid`), never a name pattern.
- A hosted session follows `Session.stop()` exactly, as the stop from the session list (it sends `SIGKILL` itself after 5 s). A hosted WSL session too: its row is its `wsl.exe` process, and `Session.stop()` signals the Claude Code process inside the distribution.
- The children of the process get no signal. An app server ends its sessions by itself on `SIGTERM`.
- The end check uses the start ticks, so a PID reused during the wait counts as ended and is never signalled.

## Dependencies

- ProcessReader, classifyProcesses
- ServerShutdownRoute (module app), its path
- SessionRegistry (module sessions)

## Requirements served

- `plan-app_processes/REQ-23`, `plan-app_processes/REQ-28`, `plan-app_processes/REQ-29`, `plan-app_processes/REQ-30`, `plan-app_processes/REQ-32`
- `plan-windows_native/REQ-15`
- `plan-windows_native/REQ-81`
