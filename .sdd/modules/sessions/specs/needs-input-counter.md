---
module: sessions
component: NeedsInputCounter
type: UI component
---

# NeedsInputCounter

**Purpose** → how many sessions need input: the count for the rail badge, and the announcement for assistive technology when it changes.

## Contract

`countNeedsInput(sessions) → number` → the number of sessions in `needs_input`. The rail badge uses it.

`NeedsInputCounter` props:
- `sessions` → the list from LiveSessionStore.

Shows:
- a `role="status"` element, always present and visually hidden. It reads "1 needs input" when N = 1, "N need input" when N > 1, and nothing when N = 0. The visible count is in the SessionFilterBar.

## Dependencies

- SessionFilter

## Requirements served

- `plan-claude_sessions_client/REQ-17`
- `plan-claude_sessions_client-ui_redesign/REQ-14`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark/REQ-21`
- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-6`, `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui/REQ-15`
- `plan-unified_ui/REQ-9`, `plan-unified_ui/REQ-22`
