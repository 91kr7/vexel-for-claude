---
request_slug: keep_session_place
date: 2026-12-30
type: evolution
size: narrow
reference: .wall-e/analysis/claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order.md
---

# Analysis — A session keeps its place while it needs input

## Request

> Le sessioni attive in qualche modo si auto-ordinano: se prendo una sessione e la trascino alla fine, dopo un po' è in prima posizione. Correggere: una sessione che passa in "Needs Input" deve conservare il suo posto nel gruppo da cui arriva e ritrovarlo dopo la risposta. In fondo al gruppo vanno solo le sessioni nuove e quelle che finiscono in "Ended". (Causa già trovata: quando una sessione passa in "Needs Input" il suo posto in "Running" viene dimenticato e, dopo la risposta, rientra in fondo come se fosse nuova; vedi src/web/sessions/next-session-order.ts e src/web/sessions/session-order.ts. La regola attuale viene dall'analisi fixed_order, "a session that changes group must appear at the end of the target group".)

## Reference

[fixed_order](claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order.md) → inside a group the order is fixed, and only the user changes it, with drag and drop. A session that changes group goes to the end of the target group (line 35), and its old place is not remembered (line 48).

Changes:
- Line 35 no longer applies to a session that comes back from "Needs Input" to the group it left. It takes its old place again.
- Line 48 no longer applies to that same case.
- Line 50 is replaced for "Resume here", see "Assumptions".
- Every other requirement of the reference stays true.

## Summary

A session that asks for input finds its place again after the answer. The order set by the user no longer changes by itself.

## Requirements

- When a session goes to "Needs Input", its place in the group it leaves must be kept.
- When the session comes back to that group, it must take that place again.
- A session that the user dragged to the end of "Running" must still be last after all the other sessions of the group have asked for input and got an answer.
- When several sessions wait at the same time, they must come back in their original relative order, whatever the order of the answers.
- When a session goes to "Needs Input" many times, its place must be the same after each answer.
- If the user reorders the group while a session waits, the new order of the other sessions must stay when that session comes back.
- A session that enters "Needs Input" must appear at the end of that group, as today.
- A drag inside "Needs Input" must not change the place that a session has in the group it left.
- A new session must appear at the end of its group, as today.
- A session that ends must appear at the end of "Ended", as today, also when it ends while it waits for input.
- The kept place must survive a page reload while the session waits.
- Hosted and external sessions must follow the same rule.

## Assumptions

Gatekeeper decisions, not human decisions:
- This is an evolution, because the reference specifies the behaviour of today and the application follows it.
- The order inside "Needs Input" does not change. The request is about the place in the group the session comes from.
- "Resume here" on an external session starts a new hosted session. It is a new entry, so it goes to the end of its group, as today.

Analyst defaults, accepted by the gatekeeper:
- If the group changed while the session waited, the session comes back next to the same neighbours, as far as they are still there.
- A session first seen in "Needs Input" has no earlier place. After the answer it goes to the end of its group, as a new one.
- An ended session loses its kept place. If the user resumes it, it counts as new.

## Scope

In scope:
- The place of a session that goes to "Needs Input" and comes back.
- The update of the tests that check the old rule.

Out of scope:
- The groups, their order, and the order inside "Needs Input" and "Ended".
- The rules of drag and drop: only inside a group, and only with the filter "All".
- The look of the cards, and the notices for a request for input.
- TD-16, the keyboard focus lost when the session of a focused card changes group.
