---
batch: estimated-cost
feature: Estimated cost
closed_req: [REQ-8, REQ-9, REQ-10, REQ-11]
depends: []
---

# Batch — Estimated cost

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/server/sessions/price-list.ts` (pricingOf) | Add the four models of the price table in `requirements.md`, each with one tier. Set the date the prices were read to 2026-12-22. The existing entries and the matching of the ids stay as they are. | REQ-8, REQ-9, REQ-10, REQ-11 | — |

## Decisions

- **REQ-9 and REQ-10 need no other change.** The "incomplete" mark already depends on whether pricingOf knows the model of each response.
- **Prices.** The values are in `../requirements.md`, table "List prices of REQ-8". They are not copied here.

## Existing tests that assert the old rule

The tester updates this test.

| File | What is out of date |
|------|---------------------|
| `src/server/sessions/price-list.test.ts` | The date the prices were read, "2026-11-06" |

The other cases of that file stay as they are. They prove REQ-10 and REQ-11.

## Human acceptance

### Scenario: A session on Opus 5.6 shows its estimated cost

- REQ → REQ-8, REQ-9
- Given → a session with one response from Opus 5.6, with 50,000 input tokens and 20,000 output tokens
- When → the user opens the session
- Then → the estimated cost shows "$0.60" with no "incomplete" mark

### Scenario: A model with no known price keeps the "incomplete" mark

- REQ → REQ-10
- Given → a session with the response of the first scenario and one response from a Claude model that the app does not know
- When → the user opens the session
- Then → the estimated cost shows "$0.60" with the "incomplete" mark

### Scenario: The cost of a model already known does not change

- REQ → REQ-11
- Given → a session with one response from Opus 5, with 50,000 input tokens and 20,000 output tokens
- When → the user opens the session
- Then → the estimated cost shows "$0.75" with no "incomplete" mark
