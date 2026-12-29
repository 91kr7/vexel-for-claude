---
module: sessions
component: RequestFollower
type: frontend service
---

# RequestFollower

**Purpose** → tells the page which requests arrived since it loaded, and in which order.

## Contract

- `ArrivedRequest` → `{ sessionId, arrival }`. `arrival` grows with each arrival in the page.
- `followRequests(previous, sessions) → FollowedRequests` → `{ seen, arrived, arrivals }`. `previous` is the last result, or `undefined` for the first list.
  - `arrived` → the latest request of each session, in order of arrival.
  - first list → `arrived` is empty: its requests do not count.
- `useRequestFollower(sessions, status) → ArrivedRequest[]` → React hook: `arrived` of the live list. It gives a new request in the same render as the new state of the session. The first list is the first one with the status `ready`.

A session of the list has a new request when it is in `needs_input` and:

```
it has a requestMark (hosted)  → the mark differs from the last one seen for that session
it has none (external)         → it was not in needs_input in the list before, or it was not in the list
```

## Rules and invariants

- A new request of a session takes the place of its earlier one in `arrived`, at the end.
- Several new requests in one list → in the order of their `lastActivity`.
- A request stays in `arrived` after its session leaves `needs_input`. The reader checks the state. It goes when the session leaves the list.
- With no new request and no session gone, `arrived` is the same array.
- It does not know which session is open.
- A list loaded again after a lost connection is compared with the last one: a request that arrived meanwhile is new.

## Dependencies

- LiveSessionStore (`SessionSummary`, `LoadStatus`)

## Requirements served

- `plan-needs_input_signal/REQ-5`, `plan-needs_input_signal/REQ-6`
