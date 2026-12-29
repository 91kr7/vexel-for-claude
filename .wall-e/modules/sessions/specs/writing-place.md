---
module: sessions
component: WritingPlace
type: frontend function
---

# WritingPlace

**Purpose** → the one rule that says where typed text goes: the message field or the terminal.

## Contract

- `isHeld(session) → boolean` → `true` when the session has `openRequest`, `openPanel` or `sendRefused`. `false` for `undefined`.
- `writingPlaceOf(session, hasField) → "field" | "terminal"` → `hasField` says whether the view shows the MessageField.

```
no field             → terminal
held                 → terminal
anything else        → field, also for a session that the page does not know yet
```

## Dependencies

- LiveSessionStore

## Requirements served

- `plan-unified_ui/REQ-75`, `plan-unified_ui/REQ-100`, `plan-unified_ui/REQ-101`
