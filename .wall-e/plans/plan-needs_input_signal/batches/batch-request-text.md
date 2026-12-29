---
batch: request-text
feature: Text of the request
closed_req: [REQ-12, REQ-13, REQ-14, REQ-15, REQ-16]
depends: []
---

# Batch — Text of the request

Requirements → `../requirements.md`. Look of the text → `.wall-e/mockups/needs_input_signal/proposal.png`. This batch changes only the text in the request box of a card.

## What this batch builds

- **Request text** → the one rule that gives the text of what a hosted session needs. The card uses it now, and the notice of the batch window-notice uses it later.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/server/sessions/session-state-tracker.ts` | While a session needs input, its summary says what it waits for: a permission, a question, or nothing when not known. The value stays as long as the state does. `waitingTool`, `openRequest` and the events of the notifications do not change. | REQ-12, REQ-14, REQ-16 | — |
| INT-2 | modify | `src/web/sessions/live-session-store.ts` | The sessions of the page carry the new value. | REQ-12, REQ-14 | INT-1 |
| INT-3 | create | frontend, sessions area | The request text of a hosted session: the question text, else the permission with its tool, else the neutral text. | REQ-12, REQ-13, REQ-14 | INT-2 |
| INT-4 | modify | `src/web/sessions/SessionList.tsx` | The request box of a hosted session shows the request text. The box of an external session does not change. | REQ-12, REQ-13, REQ-14, REQ-15 | INT-3 |

## Points to watch

- Claude asks a question in these forms. Each one must give the question text:
  - the tool `AskUserQuestion`, before it runs;
  - a permission request for `AskUserQuestion`, which sets `waitingTool` to that name;
  - a `permission_prompt` notification that follows `AskUserQuestion`;
  - the form of an MCP server (`elicitation_dialog`).
- A question wins over a `waitingTool` left by an earlier permission in the same "Needs Input" state.
- `openRequest` can close a moment before the state changes. The text must not jump to the neutral one in that moment.
- `waitingTool` feeds the system and the remote notifications. A new value there would change their texts.
- The request box also describes the card button for assistive technology. The new text must be there too.

## Notes for the tester

- `e2e/session-entries.spec.ts` checks the request box of a session with an MCP form. Its text changes by design.
- `src/web/sessions/SessionList.test.tsx` → a test that expects the label in the request box of a hosted session changes by design. The same test on an external session does not.
- Tests of the server that compare a whole session summary can need the new value.
- The texts of the system notifications have tests in `src/desktop/`. They must pass with no change.

## Human acceptance

### Scenario: The card says that Claude has a question

- REQ → REQ-12
- Given → a session in Vexel works, and another session is open
- When → Claude asks a question in the first session
- Then → its card says "Claude has a question" and the time, and the session name shows only once

### Scenario: The card names the tool of a permission

- REQ → REQ-13, REQ-16
- Given → a session in Vexel works and system notifications are on
- When → Claude asks for the permission to use Bash
- Then → the card says "Permission for Bash"
- And → the system notification has the same text as before this change

### Scenario: The card shows a neutral text when the need is not known

- REQ → REQ-14
- Given → a session in Vexel waits, and Vexel does not know for what
- When → the user looks at its card
- Then → the card says "Waiting for your input"

### Scenario: A session in another terminal keeps its text

- REQ → REQ-15
- Given → a session runs in another terminal
- When → that session starts to need input
- Then → its card shows the same text as before this change
