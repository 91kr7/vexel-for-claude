---
module: sessions
component: RequestText
type: UI component
---

# RequestText

**Purpose** → the one rule for the text of what a hosted session needs.

## Contract

- `RequestText({ session })` → reads only `requestKind` and `waitingTool` of the session. It shows the first text that applies:

```
requestKind is "question"  → "Claude has a question"
waitingTool is known       → "Permission for <tool>", with the tool in bold
otherwise                  → "Waiting for your input"
```

- `isRequestKnown(session) → boolean` → `false` when RequestText shows "Waiting for your input".

## Rules and invariants

- A question wins over a `waitingTool` left by an earlier permission.
- It never shows the session name.
- It is only for a hosted session in `needs_input`. An external session has its own text (SessionList).

## Dependencies

- LiveSessionStore (`SessionSummary`)

## Requirements served

- `plan-needs_input_signal/REQ-12`, `plan-needs_input_signal/REQ-13`, `plan-needs_input_signal/REQ-14`, `plan-needs_input_signal/REQ-17`
