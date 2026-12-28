---
slug: joined_list
date: 2026-12-28
status: validated
---

# Batches — A joined list that can be hidden

Requirements → `requirements.md`.

| Batch | Feature | REQ closed | Depends | Status | Human acceptance |
|-------|---------|------------|---------|--------|------------------|
| [joined-list](batches/batch-joined-list.md) | A joined list that can be hidden | REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-11, REQ-12, REQ-13, REQ-14, REQ-15 | — | in progress | The user hides the list and gets more room for the terminal |

## Assumptions and decisions

The defaults on the behaviour and on the look are in `requirements.md`.

- **One batch.** Human decision of 2026-12-28. The new look and the hiding of the list go together.
- **Server.** It does not change.
- **Source read.** One file, `src/web/AppLayout.tsx`, to see how the entries and the "Focus the list" shortcuts share their function. The e2e tests that change by design come from searches and from a few test cases. The list may not be complete.

## Risks

- The phone styles build on the styles that change. A comparison of screenshots before and after is the check.
- The risks of the spec stay: a click by habit on the active entry, cards that are hard to tell apart in Light, and a short flicker of the terminal.

## Departures

None.

## Coverage check

| REQ | INT |
|-----|-----|
| REQ-1 | INT-1 |
| REQ-2 | INT-2 |
| REQ-3 | INT-1, INT-2 |
| REQ-4 | INT-2 |
| REQ-5 | INT-2 |
| REQ-6 | INT-5, INT-6, INT-9 |
| REQ-7 | INT-6 |
| REQ-8 | INT-1, INT-6, INT-8 |
| REQ-9 | INT-6 |
| REQ-10 | INT-7, INT-9 |
| REQ-11 | INT-7, INT-10 |
| REQ-12 | INT-6, INT-8 |
| REQ-13 | INT-4, INT-6 |
| REQ-14 | INT-5, INT-7, INT-8 |
| REQ-15 | INT-3, INT-6 |

- Every REQ is served by at least one INT, and every INT serves at least one REQ. There is no enabling INT.
- Every REQ closes in the one batch, and is in at least one acceptance scenario.
