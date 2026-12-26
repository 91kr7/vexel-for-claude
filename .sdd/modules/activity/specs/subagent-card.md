---
module: activity
component: SubagentCard
type: UI component
---

# SubagentCard

**Purpose** → the row of one subagent in the turn tree: what it is, what it does now and for how long. It opens the subagent conversation.

## Contract

Description:
- a row: an `article` named "Subagent: <type>" ("Subagent" with no type). Surface `--role-card`, 1 px `--role-border-strong` border, `--radius-card`. A 3 px bar at the left edge: green with a glow for `running`, else neutral. It takes the full width of its place, and never more.
- its own fields are one button named "Open Conversation: <type>" ("Open Conversation" with no type), padding 11 × 12 px, 15 px at the left. The button turns `--role-row-hover` on hover. With the keyboard focus it shows the focus ring inside its edge.

Props:
- `subagent` → a `TurnSubagent` of useTurn: `{ id, type?, description?, model?, state, startedAt?, endedAt?, latestText?, currentTool?, groups }`.
- `onOpen(subagent, opener)` → optional. Called by a click on the button, or Enter or Space on it, with this `subagent` and the button element.

Exports:
- `SubagentStatePill({ state })` → the state pill below, on its own.

Shows, top to bottom:
- first line → the type (14 px, weight 600; cut with an ellipsis, full text as tooltip), and at the right end the state pill:
  - `running` → "Running", emerald.
  - `finished` → "Finished", muted grey.
  - `stopped` → "Stopped", the orange of "Interrupt".
- the description → one line, 12.5 px, `--text-secondary`, cut with an ellipsis, full text as tooltip.
- a mono 11.5 px muted line → the model on the left (cut with an ellipsis, full text as tooltip), the duration on the right:
  - running → the time since `startedAt` in the short form (ElapsedTime), counting up every second.
  - finished or stopped → `shortDuration(endedAt - startedAt)`, fixed.
- the latest text → at most two lines, cut with an ellipsis at the end of the second, full text as tooltip. Mono 12 px, `--text-secondary`.
- the current tool → one mono 11.5 px muted line: "<name>: <argument>", or "<name>" with no argument, cut with an ellipsis; then "+N" when `others` is N > 0. Tooltip: the whole line.

## Rules and invariants

- A missing field leaves its place empty, and the other fields keep their place: no type → no text; no description, no model, no latest text, no current tool → an empty line; no `startedAt`, or a finished subagent with no valid `endedAt` → no duration.
- The row holds no other subagent: the nested subagents show outside it (TurnTreeView).
- A text that does not fit the width ends with an ellipsis, so the row is never wider than its place.
- The button is the only action of the row.

## Dependencies

- ElapsedTime, shortDuration, useTurn (types)
- WebEntry (`status-pill`), ThemeTokens (module app)

## Requirements served

- `plan-session_activity/REQ-32`, `plan-session_activity/REQ-33`, `plan-session_activity/REQ-34`, `plan-session_activity/REQ-35`, `plan-session_activity/REQ-36`, `plan-session_activity/REQ-44`, `plan-session_activity/REQ-49`, `plan-session_activity/REQ-55`
- `plan-subagent_panel/REQ-8`, `plan-subagent_panel/REQ-9`, `plan-subagent_panel/REQ-13`
- `plan-unified_ui/REQ-65`
