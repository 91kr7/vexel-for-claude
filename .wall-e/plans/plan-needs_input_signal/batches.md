---
slug: needs_input_signal
date: 2026-12-29
status: validated
---

# Batches — A clear signal for sessions that need input

Requirements → `requirements.md`.

| Batch | Feature | REQ closed | Depends | Status | Human acceptance |
|-------|---------|------------|---------|--------|------------------|
| [request-text](batches/batch-request-text.md) | Text of the request | REQ-12, REQ-13, REQ-14, REQ-15, REQ-16 | — | certified | The card says that Claude has a question |
| [session-card-state](batches/batch-session-card-state.md) | State of a session on its card | REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-11 | request-text | certified | A session that starts to wait turns amber and pulses |
| [window-notice](batches/batch-window-notice.md) | Notice in the window | REQ-17, REQ-18, REQ-19, REQ-20, REQ-21, REQ-22, REQ-23, REQ-24, REQ-25, REQ-26, REQ-27, REQ-28, REQ-29, REQ-30 | request-text, session-card-state | in progress | The user answers a waiting session from the notice, with the list hidden |

## Assumptions and decisions

The defaults on the behaviour are in `requirements.md`.

- **Three batches.** One for each feature of the requirements. The first is small, and the other two use what it adds.
- **The server says what a session waits for.** `openRequest` is not enough, for two reasons. It closes while the state is still "Needs Input", and its `list` number also grows when the screen shows another list for the same permission. So the session summary gets values of its own. `openRequest` and `waitingTool` do not change, because the phone keys and the system notifications use them.
- **The page follows the requests in one place.** The pulses and the notice need the same facts: which requests arrived since the page loaded, and in which order. The batch session-card-state builds it, and the batch window-notice uses it.
- **A request that arrives while the page is disconnected** counts as new when the page connects again. The notice of today does the same.
- **A session that is open when its request arrives** counts as already opened for that request (REQ-22). It gets no notice when the user opens another session.
- **Name.** "The notice" is the component NeedsInputSnackbar. The component NewerVersionNotice is a different thing and does not change.
- **Source read.** `src/server/sessions/session-state-tracker.ts`, to see what tells a new request from a redraw. The style files and the tests come from searches, so the lists of tests may not be complete.

## Departures

None.

## Coverage check

| REQ | Batch | INT |
|-----|-------|-----|
| REQ-1 | session-card-state | INT-4, INT-5, INT-6 |
| REQ-2 | session-card-state | INT-5, INT-6 |
| REQ-3 | session-card-state | INT-4, INT-5, INT-6 |
| REQ-4 | session-card-state | INT-4, INT-5, INT-6 |
| REQ-5 | session-card-state | INT-1, INT-2, INT-4, INT-5 |
| REQ-6 | session-card-state | INT-1, INT-2, INT-3, INT-4 |
| REQ-7 | session-card-state | INT-5, INT-6 |
| REQ-8 | session-card-state | INT-5, INT-6 |
| REQ-9 | session-card-state | INT-5 |
| REQ-10 | session-card-state | INT-4, INT-5 |
| REQ-11 | session-card-state | INT-5, INT-6 |
| REQ-12 | request-text | INT-1, INT-2, INT-3, INT-4 |
| REQ-13 | request-text | INT-3, INT-4 |
| REQ-14 | request-text | INT-1, INT-2, INT-3, INT-4 |
| REQ-15 | request-text | INT-4 |
| REQ-16 | request-text | INT-1 |
| REQ-17 | window-notice | INT-2, INT-4 |
| REQ-18 | window-notice | INT-2 |
| REQ-19 | window-notice | INT-3 |
| REQ-20 | window-notice | INT-1 |
| REQ-21 | window-notice | INT-1 |
| REQ-22 | window-notice | INT-1 |
| REQ-23 | window-notice | INT-1, INT-3 |
| REQ-24 | window-notice | INT-4, INT-5 |
| REQ-25 | window-notice | INT-2, INT-4 |
| REQ-26 | window-notice | INT-2, INT-4 |
| REQ-27 | window-notice | INT-2, INT-3 |
| REQ-28 | window-notice | INT-4 |
| REQ-29 | window-notice | INT-5 |
| REQ-30 | window-notice | INT-4, INT-5 |

- Every REQ is served by at least one INT, and every INT serves at least one REQ. There is no enabling INT.
- No REQ is split across batches. Each one is in at least one acceptance scenario of its batch.
