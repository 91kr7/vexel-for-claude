---
module: sessions
component: SessionFilter
type: frontend function
---

# SessionFilter

**Purpose** → which sessions each filter of the session list selects.

## Contract

- `matchesFilter(session, filter) → boolean`:

| `filter` | Selects |
|----------|---------|
| `all` | every session |
| `needs-input` | state `needs_input` |
| `running` | state `working` |
| `favorites` | `favorite: true` |

- `countMatching(sessions, filter) → number` → how many of the sessions the filter selects.

## Rules and invariants

- Hosted and external sessions follow the same rule.
- An idle session is not in `running`, although its card is in the group "Running".

## Requirements served

- `plan-unified_ui/REQ-22`, `plan-unified_ui/REQ-23`
