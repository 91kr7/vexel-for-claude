---
slug: needs_input_signal
date: 2026-12-29
spec: .wall-e/analysis/needs_input_signal.md
status: validated
---

# Requirements — A clear signal for sessions that need input

- "The mock" → `.wall-e/mockups/needs_input_signal/mock.html`, look "Proposta". It gives the look of the band, the amber card, the pulses and the notice.
- "The open session" → the session shown in the main area. On the phone it stays the open one behind the list.
- "Hosted session" → a session that runs in Vexel. "External session" → a session in another terminal.
- "Request" → what Claude asks and waits for: a permission or a question. Several questions asked together are one request.
- "The notice" → the box in the window that says that a session needs input. System notifications are a different thing.
- Every REQ holds on the PC interface and on the phone interface, unless it names one of them.

## Feature: State of a session on its card

| ID | Requirement |
|----|-------------|
| REQ-1 | Every session card, hosted or external, has a band on its left side that follows the state without a reload: green when the session works, amber when it needs input, grey when it is idle or ended. |
| REQ-2 | The amber band is wider than the green and the grey ones. |
| REQ-3 | The card of a session that needs input and is not open has an amber background and an amber border. |
| REQ-4 | The card of the open session keeps its own fill and blue border when the session needs input, and takes the amber band. |
| REQ-5 | When a request arrives in a session that is not open, its card pulses three times and then stays still, also when the same session already had an earlier request. |
| REQ-6 | The pulses never play for the open session, for a session that already waits when the page loads, or a second time for the same request after a refresh of the list, a change of filter, list or theme. |
| REQ-7 | An amber card under the pointer or with the keyboard focus is still easy to tell from an amber card at rest. |
| REQ-8 | The text "Needs Input" stays on the card, and every text on an amber card meets WCAG 2.2 AA contrast in the three themes and in both window looks. |
| REQ-9 | With reduced motion the pulses do not play, and the band and the amber card stay. |
| REQ-10 | During the pulses the card takes clicks, keys and drags as at rest, and the focus does not move. |
| REQ-11 | The cards keep their other content, order, groups, filters and actions, and the band covers none of them at any width of the list. |

## Feature: Text of the request

| ID | Requirement |
|----|-------------|
| REQ-12 | When Claude asks a question in a hosted session, the card says "Claude has a question", for every form in which Claude asks it, and never shows the name of an internal tool in its place. |
| REQ-13 | For a permission request of a hosted session, the card keeps the text of today, for example "Permission for Bash". |
| REQ-14 | When Vexel does not know what a hosted session needs, the card says "Waiting for your input" and does not repeat the session name. |
| REQ-15 | The card of an external session that needs input keeps the text of today. |
| REQ-16 | System notifications, remote notifications (ntfy), the sound and the tray keep their texts and their behaviour. |

## Feature: Notice in the window

| ID | Requirement |
|----|-------------|
| REQ-17 | When a request arrives in a session that is not open, an amber notice shows the project name, "needs your input" and the text of the request as on the card. For an external session, or when what is needed is not known, it shows only the project name and "needs your input". |
| REQ-18 | The notice has the button "Reply" for a hosted session and "Open" for an external session, and both open the session. |
| REQ-19 | The notice shows with the session list, with the project list and with the list hidden, and it does not show a hidden list. |
| REQ-20 | The notice has no time limit: it goes only when the user opens the session, when the session no longer needs input, or when a later request takes its place. |
| REQ-21 | One notice shows at a time, for the latest request, also when that request comes from a session that already had an earlier one. |
| REQ-22 | When the notice goes, the notice of the latest other request shows, if its session still needs input and the user has not opened it since that request. |
| REQ-23 | The open session never has a notice, and a session that already waits when the page loads has none until its next request. |
| REQ-24 | The text of the notice meets WCAG 2.2 AA contrast in the three themes and in both window looks, also with a busy terminal behind it. |
| REQ-25 | The notice does not take the focus when it shows, and the page around it takes clicks and keys as before. |
| REQ-26 | The button of the notice works with the keyboard and shows a visible focus. |
| REQ-27 | Assistive technology announces each notice when it shows, also when it takes the place of another one. |
| REQ-28 | With reduced motion the notice shows and goes with no movement, with the same colours and content. |
| REQ-29 | On the phone interface, the notice never covers the bottom bar, the key row or the message field. |
| REQ-30 | A short message that shows together with the notice stays whole and readable, and so does the notice. |

## Changes to today's behavior

"Point n" → a point of the proposal that the human approved with the mock, quoted in the analysis, section "Request".

| REQ | Today | After | Asked by |
|-----|-------|-------|----------|
| REQ-1 | On the PC the cards have no band. On the phone they have one. | The PC cards have it too. | Raw request ("questa barra non c'è più"), point 1 |
| REQ-2 | On the phone every band has the same width. | The amber one is wider. | Point 1 |
| REQ-3 | The card that needs input has the same background and border as the others. | Both are amber. | Point 2 |
| REQ-5 | A card that starts to need input moves to its group with no effect. | It also pulses three times, and again at a second request of the same session. | Point 2 ("quando arriva la richiesta"), which sets no exception for a second request |
| REQ-12 | The card repeats the session name, or can say "Permission for AskUserQuestion". | It says "Claude has a question". | Point 4 |
| REQ-14 | The card repeats the session name. | It says "Waiting for your input". | Raw request ("Compare solo una scrittina [...] non c'è più un identificativo che mi dice che sta in attesa di un input"). The wording is a gatekeeper decision |
| REQ-17 | The notice has a blue border and says only "<project> needs your input". | It is amber and says what is needed. | Raw request ("non me ne accorgo"), point 3 |
| REQ-18 | The button is always "Open", as a text link. | It is a full button, "Reply" for a hosted session. | Point 3 |
| REQ-21 | A second request of a session that never left the state "Needs Input" gives no new notice. | It gives a new one. | Point 3, which sets no exception for a second request |
| REQ-22 | A newer notice replaces the earlier one, which never comes back. | The earlier one comes back if its session still waits. | Point 3 ("resta finché non apri la sessione o la richiesta si chiude") |
| REQ-1 to REQ-30 on the phone | The phone has its own band and a one-line notice at the top. | It gets the same signals as the PC. The notice keeps its place at the top of the page. | Human decision of 2026-12-29, on the question about the phone |

## Assumptions

The analysis already lists its own assumptions. These are planner defaults:

- **Text of REQ-14.** The analysis asks for a neutral text and gives none.
- **Plan approval.** Claude Code asks it as a permission, so the card keeps "Permission for ExitPlanMode" (REQ-13).
- **End of a request (REQ-20).** The signals follow the state "Needs Input". After a "No" to a permission, Claude Code reports nothing until the next message, so the card and the notice can stay until then.
- **New request in an external session (REQ-5, REQ-21).** Vexel sees only its state. A second request counts as new only if the state changed in between.
- **Card not on screen (REQ-5).** If a filter or a hidden list hides the card when the request arrives, the pulses do not play later.
- **Notice on the phone (REQ-29).** It keeps its place at the top of the page, where it covers nothing. While the on-screen keyboard is open it is hidden, as today, and it comes back after.
- **Dialogs.** An open dialog stays above the notice, as today.
