---
module: sessions
component: sendHoldOf
type: backend function
---

# sendHoldOf

**Purpose** → the one rule that says whether a message cannot go out to a session, and why.

## Contract

- `sendHoldOf({ openRequest, showsAnswerList }) → "request" | "panel" | undefined`

```
openRequest is not undefined → "request"
showsAnswerList() is true    → "panel"
otherwise                    → undefined
```

## Rules and invariants

- MessageRoute refuses by this rule, and SessionStateTracker gives its result to the page. No other code decides a hold.

## Seen on the real Claude Code

Version 2.1.358, 2026-12-26, at 48 × 30 and at 40 × 11 (a phone with the keyboard open). Times from the key to the output that changes the answer of the rule.

| Case | Hold starts | Hold ends |
|------|-------------|-----------|
| folder trust question | with the question | 3 to 6 ms after the answer |
| `/resume` | 10 to 20 ms after Enter | 70 ms after the last Esc |
| `/config` | 20 ms after Enter | 70 ms after the last Esc |
| `/help` | 10 to 20 ms after Enter | 70 ms after Esc |

- The folder trust question has no numbers, and "No, exit" is its first choice.
- With a search text, `/resume` closes at the third Esc. `/config` closes at the second.
- Four long answers, with lists, tables and code blocks, up to 25 s each → the hold never changed, looked at after each output.
- One look at the screen costs less than 0.1 ms.

## Dependencies

- showsAnswerList

## Requirements served

- `plan-unified_ui/REQ-71`, `plan-unified_ui/REQ-75`, `plan-unified_ui/REQ-101`
