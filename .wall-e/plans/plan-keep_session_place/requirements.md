---
slug: keep_session_place
date: 2026-12-30
spec: .wall-e/analysis/keep_session_place.md
status: validated
---

# Requirements — A session keeps its place while it needs input

- "Group" → a state group of the session list: "Needs Input", "Running", "In Other Terminals", "Ended".
- "Home group" → the group a session leaves when it goes to "Needs Input": "Running" for a hosted session, "In Other Terminals" for an external one.
- "A session waits" → it is in "Needs Input".
- "fixed_order" → `plan-claude_sessions_client-ui_redesign-material3_mock-studio_dark-english_ui-history_search-fixed_order`.

## Feature: Place kept while a session waits

| ID | Requirement |
|----|-------------|
| REQ-1 | A session that comes back from "Needs Input" to its home group takes the place it had there, after every answer. |
| REQ-2 | Sessions that wait at the same time come back in their original relative order, whatever the order of the answers. |
| REQ-3 | If sessions enter or leave the home group while a session waits, that session comes back next to the same neighbours, as far as they are still there. |
| REQ-4 | If the user reorders the home group while a session waits, the other sessions keep the new order when that session comes back. |
| REQ-5 | A session that the user drags to the end of its group is still last after the other sessions have waited and come back, also those that waited during the drag. Only a session that enters the group for the first time goes after it. |
| REQ-6 | A drag inside "Needs Input" does not change the place of any session in its home group. |
| REQ-7 | The kept place survives a page reload while the session waits. |
| REQ-8 | REQ-1 to REQ-7 hold for hosted and for external sessions. |
| REQ-9 | A session that starts to wait appears at the end of "Needs Input". |
| REQ-10 | A new session appears at the end of its group. |
| REQ-11 | A session first seen in "Needs Input" goes to the end of its home group after the first answer. |
| REQ-12 | A session that ends appears at the end of "Ended", also when it ends while it waits. It loses its place in the home group. |

## Changes to today's behavior

"Raw request" → the text quoted in the analysis, section "Request".

| REQ | Today | After | Asked by |
|-----|-------|-------|----------|
| REQ-1 | After the answer, the session goes to the end of its home group (fixed_order/REQ-3). | It takes its old place. | Raw request ("deve conservare il suo posto nel gruppo da cui arriva e ritrovarlo dopo la risposta") |
| REQ-2 | The sessions come back in the order of the answers. | They come back in their original order. | Raw request, same sentence |
| REQ-3 | The session goes to the end, whatever happened in the group. | It comes back next to its neighbours. | Raw request, same sentence. The rule on the neighbours is an analyst default, accepted by the gatekeeper |
| REQ-5 | A session dragged to the end moves up each time another one waits and comes back. | It stays last. | Raw request ("se prendo una sessione e la trascino alla fine, dopo un po' è in prima posizione") |
| REQ-7 | The place is lost as soon as the session waits, with or without a reload. | It is kept, also through a reload. | Raw request ("deve conservare il suo posto"). The reload comes from fixed_order/REQ-5 and fixed_order/REQ-9 |
| REQ-8 | External sessions lose their place in the same way. | They keep it too. | Raw request ("nel gruppo da cui arriva"), which names no kind of session |

REQ-4, REQ-6 and REQ-9 to REQ-12 keep today's behavior.

## Assumptions

The analysis already lists its own assumptions. These are planner defaults:

- **Drag to the first place.** It works like REQ-5: the session is still first after the waiting ones come back.
- **Drop on the current place.** It changes nothing, kept places included.
- **Drag between two sessions, with a waiting one in the same gap.** The dragged session lands right before the session that follows it in the list, so the waiting one comes back above it.
- **Same browser.** The place is kept with the saved order of fixed_order, so another browser has its own.
- **Update of the application.** A session that already waits when the user installs this change has no kept place. It goes to the end once, as in REQ-11.

## Constraints on the whole plan

- Every requirement of fixed_order stays true. Only fixed_order/REQ-3 has an exception now: the return from "Needs Input" to the home group.
- Out of scope: see the analysis, section "Scope".
