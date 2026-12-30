---
module: sessions
component: nextSessionOrder
type: frontend function
---

# nextSessionOrder

**Purpose** → the order rule: the new order of each group of the session list, from the previous order and the current sessions.

## Contract

Terms:

- a session waits → its state is `needs_input`.
- its home group → `running` for a hosted session, `external` for an external one.

Function:

- `nextSessionOrder(previous, sessions) → SessionOrder` → a new order. The inputs are not changed.
  - every session goes in the list of its group, as `groupSessions` decides the group.
  - a session already in the previous list of its group keeps its place. The other sessions keep their relative order.
  - a session that waits and is in the previous list of its home group stays in that list too, at its place. So it finds its place again when it no longer waits.
  - a session that waits and is not in the previous list of its home group is not added to it.
  - a new session, or one that is now in a group whose previous list does not have it, goes at the end of that group. Several of them → the most recent `lastActivity` first.
  - a session missing from `sessions` drops out of the order.
  - in every other case, a session that left a group is no longer in that group's list. If it comes back, it is new there and goes at the end. A session that ends leaves the list of its home group, also when it ends while it waits.
  - a group with no session has no list. A home group whose sessions all wait still has the list of the kept places.
  - empty `previous` → each group in latest-activity order.

## Rules and invariants

- `groupSessions(sessions, nextSessionOrder(previous, sessions))` lists the sessions in the same order as `groupSessions(sessions, previous)`.
- Every session id of `sessions` is in the list of its group. Only a session that waits can be in a second list, the one of its home group.
- No list has the same id twice, or an id that is not in `sessions`.

## Dependencies

- groupSessions (`SessionOrder`)

## Requirements served

- `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order/REQ-1` to `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order/REQ-4`
- `plan-keep_session_place/REQ-1` to `plan-keep_session_place/REQ-3`, `plan-keep_session_place/REQ-5` to `plan-keep_session_place/REQ-12`
