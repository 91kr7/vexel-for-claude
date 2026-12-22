---
status: validated
---

# Batches — Context window and prices of the current models

| Batch | Feature | REQ closed | Depends | Status | Human acceptance |
|-------|---------|------------|---------|--------|------------------|
| [context-window](batches/batch-context-window.md) | Context window | REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7 | — | certified | A session on Opus 5.6 shows its real context percentage |
| [estimated-cost](batches/batch-estimated-cost.md) | Estimated cost | REQ-8, REQ-9, REQ-10, REQ-11 | — | implemented | A session on Opus 5.6 shows its estimated cost |

Execution order: `context-window`, `estimated-cost`. The two batches do not depend on each other.

## Assumptions and decisions

- **One intervention per batch.** Each rule lives in one component. No new component is created.
- **List of the 200,000 models.** The app lists the models with the small window, not those with the large one. A future Claude model then needs no change to its window. Its price must still be added by hand (REQ-10).
- **Ids of cloud providers.** An id that does not start with `claude-`, such as `us.anthropic.claude-opus-5-6`, counts as non-Claude and keeps 200,000. For the window, a date suffix is `-YYYYMMDD` or `@YYYYMMDD`, so `claude-opus-4-5@20251101` keeps 200,000 (gatekeeper decision, 2026-12-22). The price list keeps its id matching as it is.
- **Tests.** Vitest and browser Playwright only. No batch plans Electron e2e (knowledge base `electron-e2e-separate`).

## Departures

None. No human decision contradicts the spec.

## Coverage check

| REQ | INT | Closes in |
|-----|-----|-----------|
| REQ-1 | `batch-context-window/INT-1` | context-window |
| REQ-2 | `batch-context-window/INT-1` | context-window |
| REQ-3 | `batch-context-window/INT-1` | context-window |
| REQ-4 | `batch-context-window/INT-1` | context-window |
| REQ-5 | `batch-context-window/INT-1` | context-window |
| REQ-6 | `batch-context-window/INT-1` | context-window |
| REQ-7 | `batch-context-window/INT-1` | context-window |
| REQ-8 | `batch-estimated-cost/INT-1` | estimated-cost |
| REQ-9 | `batch-estimated-cost/INT-1` | estimated-cost |
| REQ-10 | `batch-estimated-cost/INT-1` | estimated-cost |
| REQ-11 | `batch-estimated-cost/INT-1` | estimated-cost |

Every REQ is served by one INT and closes in one batch. Every INT serves at least one REQ. There is no enabling intervention.
