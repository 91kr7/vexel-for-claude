---
slug: keep_session_place
date: 2026-12-30
status: validated
---

# Batches — A session keeps its place while it needs input

Requirements → `requirements.md`.

| Batch | Feature | REQ closed | Depends | Status | Human acceptance |
|-------|---------|------------|---------|--------|------------------|
| [kept-place](batches/batch-kept-place.md) | Place kept while a session waits | REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-11, REQ-12 | — | implemented | A session dragged to the end stays last |

## Assumptions and decisions

The defaults on the behaviour are in `requirements.md`.

- **One batch.** The requirements have one feature.
- **The kept place is the id itself.** The id of a waiting session stays in the list of its home group. The alternative was to save a position number or the neighbours next to the order. It needs a new saved format, and the place must be computed again at each change of the group.
- **No change to the saved format.** The orders already saved in the browsers of the users stay valid.
- **No new component.** Both interventions modify an existing file.
- **Source read.** `src/web/sessions/session-order-store.ts`, to check that a saved order with the same id in two groups is accepted. It is. The tests named in the batch were read too.

## Departures

None.

## Coverage check

| REQ | Batch | INT |
|-----|-------|-----|
| REQ-1 | kept-place | INT-1 |
| REQ-2 | kept-place | INT-1 |
| REQ-3 | kept-place | INT-1 |
| REQ-4 | kept-place | INT-2 |
| REQ-5 | kept-place | INT-1, INT-2 |
| REQ-6 | kept-place | INT-1, INT-2 |
| REQ-7 | kept-place | INT-1 |
| REQ-8 | kept-place | INT-1 |
| REQ-9 | kept-place | INT-1 |
| REQ-10 | kept-place | INT-1 |
| REQ-11 | kept-place | INT-1 |
| REQ-12 | kept-place | INT-1 |

- Every REQ is served by at least one INT, and every INT serves at least one REQ. There is no enabling INT.
- No REQ is split across batches. Each one is in at least one acceptance scenario.
- REQ-9, REQ-10, REQ-11 and REQ-12 are today's behaviour. INT-1 must keep them.
