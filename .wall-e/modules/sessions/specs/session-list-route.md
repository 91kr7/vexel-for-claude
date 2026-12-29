---
module: sessions
component: SessionListRoute
type: REST endpoint
---

# SessionListRoute

**Purpose** → gives the page the sessions the client hosts and the external sessions.

## Contract

- `registerSessionListRoute(app, tracker, external?, runningTools?)` → `external` is the ExternalSessionScanner. Without it, the array has only hosted sessions. `runningTools` is the RunningToolMonitor. Without it, no entry has `runningTool`.
- `registerSessionListRoute(app, tracker, external?, runningTools?, usageMonitor?)` → `usageMonitor` is the UsageMonitor. Without it, no entry has `usage`.
- `registerSessionListRoute(app, tracker, external?, runningTools?, usageMonitor?, activityMonitor?)` → `activityMonitor` is the ActivityMonitor. Without it, no entry has `liveActivity`.
- `GET /api/sessions` → `200`. Body: array of:
  - the hosted sessions: `{ id, folder, label, state, lastActivity, waitingTool?, requestKind?, requestMark?, openRequest?, openPanel?, resumable? }` (SessionSummary of SessionStateTracker), in start order;
  - then the current external sessions: `{ id, folder, label, state, lastActivity, external: true }` (ExternalSessionScanner `list()`).
  - each entry, hosted or external, also has `runningTool` when RunningToolMonitor `get(id)` gives one.
  - each entry, hosted or external, in any state, also has `usage` (`{ context?, tokens?, cost? }`) when UsageMonitor `get(id)` gives one.
  - each entry, hosted or external, in any state, also has `liveActivity` (`{ atWork, latestText?, lastEventAt?, waitingFor? }`) when ActivityMonitor `get(id)` gives one.

## Rules and invariants

- Ended sessions stay in the array until DismissSessionRoute or ResumeEndedSessionRoute removes them, or the server stops.
- The array is the same after a page reload: it lives in the server, not in the page.

## Dependencies

- SessionStateTracker
- ExternalSessionScanner (module external)
- RunningToolMonitor, UsageMonitor
- ActivityMonitor (module activity)

## Requirements served

- `plan-needs_input_signal/REQ-5`, `plan-needs_input_signal/REQ-6`
- `plan-unified_ui/REQ-67`, `plan-unified_ui/REQ-71`, `plan-unified_ui/REQ-75`, `plan-unified_ui/REQ-101`
- `plan-claude_sessions_client/REQ-11`, `plan-claude_sessions_client/REQ-12`, `plan-claude_sessions_client/REQ-20`, `plan-claude_sessions_client/REQ-29`, `plan-claude_sessions_client/REQ-30`
- `plan-session_list_improvements/REQ-2`, `plan-session_list_improvements/REQ-5`
- `plan-session_list_improvements/REQ-14`
- `plan-session_usage/REQ-1`, `plan-session_usage/REQ-2`
- `plan-session_activity/REQ-2`, `plan-session_activity/REQ-16`
