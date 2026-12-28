---
batch: context-window
feature: Context window
closed_req: [REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7]
depends: []
---

# Batch — Context window

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/server/sessions/context-window.ts` (contextWindowOf) | Replace the list of extended models with a list of the 200,000 models. Any other Claude id gets 1,000,000. The rules for the `[1m]` marker, for more than 200,000 used tokens and for a non-Claude or empty id stay as they are. | REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7 | — |

## Decisions

- **Claude id.** An id is a Claude id when it starts with `claude-`, in any letter case.
- **200,000 models.** The ids of Opus 4.6, 4.5, 4.1 and 4, Sonnet 4.6, 4.5 and 4, Haiku 4.5, and every id of Claude 3 and older (`claude-3-…`, `claude-2…`, `claude-instant…`). Each id matches with or without a date suffix, `-YYYYMMDD` or `@YYYYMMDD`. For example, `claude-opus-4-5@20251101` keeps 200,000.
- **Whole id.** `claude-opus-4` must not match `claude-opus-4-7` or `claude-opus-4-8`. Only the Claude 3 and older ids match by prefix.
- **REQ-7 needs no other change.** The percentage and the highlights already use the window that contextWindowOf returns.

## Existing tests that assert the old rule

The tester updates these tests. Their fixtures use Haiku 5.5 as a 200,000 model. A fixture that needs a 200,000 window can use `claude-haiku-4-5`, but its prices differ, so check the asserted costs too.

| File | What is out of date |
|------|---------------------|
| `src/server/sessions/context-window.test.ts` | Haiku 5.5 at 200,000, below the limit and at exactly 200,000 used tokens |
| `src/server/sessions/context-occupancy.test.ts` | The default model of the fixture is Haiku 5.5 with a 200,000 window |
| `src/server/sessions/usage-monitor.test.ts` | The default model of the fixture is Haiku 5.5 with a 200,000 window |
| `src/server/sessions/usage-api.test.ts` | Haiku 5.5 with a 200,000 window. One of these tests also asserts a cost. |
| `e2e/context-occupancy.spec.ts` | The default model of the fixture is Haiku 5.5, with "/ 200k" and its percentages |
| `e2e/header-footer.spec.ts` | Haiku 5.5 with "45.2k / 200k · 23%" and "184k / 200k · 92%" |
| `e2e/window-frame.spec.ts` | Haiku 5.5 with "45.2k / 200k · 23%" |
| `e2e/session-cards.spec.ts` | Haiku 5.5 with "23%" |

## Human acceptance

### Scenario: A session on Opus 5.6 shows its real context percentage

- REQ → REQ-1, REQ-7
- Given → a session whose last response is from Opus 5.6, with 150,000 used tokens
- When → the user opens the session
- Then → the context figure shows "150k / 1M · 15%" with no highlight

### Scenario: A Claude model that the app does not know gets the large window

- REQ → REQ-2, REQ-7
- Given → a session whose last response is from a newer Claude model that the app does not know, with 150,000 used tokens
- When → the user opens the session
- Then → the context figure shows "150k / 1M · 15%" with no highlight

### Scenario: A model with the small window keeps it

- REQ → REQ-3, REQ-4, REQ-5, REQ-7
- Given → three sessions with 150,000 used tokens each: one on Opus 4.6 without the `[1m]` marker, one on Opus 4.5, one on a non-Claude model
- When → the user looks at the session list
- Then → each of the three entries shows "75%" with the warning highlight

### Scenario: Opus 4.6 with the `[1m]` marker has the large window

- REQ → REQ-3
- Given → a session whose last response is from Opus 4.6 with the `[1m]` marker, with 150,000 used tokens
- When → the user opens the session
- Then → the context figure shows "150k / 1M · 15%"

### Scenario: More than 200,000 used tokens mean the large window

- REQ → REQ-6
- Given → a session whose last response is from Opus 4.5, with 300,000 used tokens
- When → the user opens the session
- Then → the context figure shows "300k / 1M · 30%"
