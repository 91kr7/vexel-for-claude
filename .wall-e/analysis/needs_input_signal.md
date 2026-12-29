---
request_slug: needs_input_signal
date: 2026-12-29
type: evolution
size: ordinary
reference: .wall-e/analysis/joined_list.md
---

# Analysis — A clear signal for sessions that need input

## Request

> Ho trovato un bug nella pagina delle sessioni. Una volta le sessioni avevano una sorta di banda a sinistra che identificava lo stato. Verde era quella in corso, arancione e giallo, se ben ricordo, erano quelle in attesa di un input. E al momento questa barra non c'è più, e quando una sessione mi richiede un input non viene notificato di fatto, quindi non me ne accorgo. Compare solo una scrittina sopra la parte che mostra quanto è il contesto della sessione, ma non c'è più un identificativo che mi dice che sta in attesa di un input. Quindi creami un mock che va a fissare questo problema.

The human then approved the mock with "perfetto!". Every later phase must open it. It is in `.wall-e/mockups/needs_input_signal/`:
- `mock.html` → the look to build is "Proposta". "Simula una richiesta di input" shows the arrival of a request.
- `today.png` → the look of today.
- `proposal.png`, `proposal-light.png` → the approved look, in Dark Blue and Light.

The proposal that the human approved with the mock:

> 1. **Banda su ogni sessione:** verde se sta lavorando, ambra se aspetta te, grigia se è ferma. Quella ambra è più larga.
> 2. **Scheda in attesa tutta ambra**, sfondo e bordo compresi, con tre impulsi luminosi quando arriva la richiesta. Se la sessione in attesa è quella già aperta, la scheda mantiene il bordo azzurro e prende la banda ambra, senza avviso.
> 3. **Avviso più evidente nella finestra:** è ambra, dice cosa serve e ha il pulsante **Reply**. Si vede anche con la lista nascosta e resta finché non apri la sessione o la richiesta si chiude.
> 4. **Testo chiaro per le domande:** "Claude has a question", instead of the name of the session repeated.
> 5. Le notifiche di sistema restano come oggi.

## Reference

[joined_list.md](joined_list.md) → the current look of the session cards. The PC cards have no state band. That was an assumption of its planner, not a human decision (`.wall-e/plans/plan-joined_list/requirements.md`, "Assumptions").

Changes:
- The state band comes back on the PC. The phone already has it.
- A card that needs input is amber as a whole.
- The notice in the window is easier to see, says what is needed, and stays while the request is open.
- A question from Claude has its own text.

## Summary

Make a session that needs input impossible to miss in the Vexel window, and make the state of every session visible at a glance.

## Requirements

### Functional

State band
- Every session card must have a band on its left side: green when the session works, amber when it needs input, grey when it is idle or ended.
- The amber band must be wider than the others.
- The band must change with the state, without a reload.

Card that needs input
- The card of a session that needs input and is not open must have an amber background and an amber border.
- The card of the open session must keep its own fill and blue border, and take the amber band when it needs input.
- When a request arrives in a session that is not open, its card must pulse three times and then stay still.
- A refresh of the list, a filter or a change of theme must not play the pulses again for the same request.

Text of the request
- When Claude asks a question in a hosted session, the card and the notice must say "Claude has a question", for every form in which Claude asks it.
- The name of an internal tool must never stand in place of that text.
- For a permission request, the card must keep the text of today, for example "Permission for Bash".
- When Vexel does not know what a hosted session needs, its card must show a neutral text instead of the session name again.
- The card of a session in another terminal must keep the text of today, because its name shows only there.

Notice in the window
- When a request arrives in a session that is not open, an amber notice must show the project name, "needs your input" and what is needed.
- When what is needed is not known, and for a session in another terminal, the notice must say only that the session needs input.
- The notice must have the button "Reply" for a hosted session and "Open" for a session in another terminal. Both must open the session.
- The notice must show with the session list, with the project list and with the list hidden.
- The notice must not expire by time. It must go when the user opens the session or when the request closes.
- One notice must show at a time, for the latest request.
- When that notice goes, the notice of the next session that still waits, and was not opened since its request, must show.
- The open session must never have a notice.

Phone
- The phone interface must get the same band, amber card, pulses, texts and notice.
- On the phone, the notice must not cover the bottom bar, the key row or the message field.

### Non-functional

- The new look must work in the Light, Dark and Dark Blue themes and in both window looks.
- Text must meet WCAG 2.2 AA contrast on the amber card and on the notice, also with a busy terminal behind the notice.
- The state must never be given by colour alone: the text "Needs Input" must stay on the card.
- With reduced motion, the pulses must not play. The band, the colours and the notice must stay.
- The pulses and the notice must not block input or take the focus from the terminal.
- The button of the notice must work with the keyboard and show a visible focus.
- Assistive technology must announce the notice when it shows.
- Every new text must be in English.

## Assumptions

Gatekeeper decisions, not human decisions:
- This is an evolution, because it reverses a choice of the reference and adds behaviour.
- One notice at a time, with the next one after it. The mock loses the earlier notice, but approved point 3 says that a notice stays until its session is opened or its request closes.
- "Open" for a session in another terminal, because Vexel cannot answer there.
- The phone changes too. The approved points name no limit to the PC, and [unified_ui.md](unified_ui.md) wants one look.
- The notice keeps the glass of [popup_glass.md](popup_glass.md), with the amber tint, border and band of the mock. The human confirmed the glass on 2026-12-26 ([unified_ui.md](unified_ui.md), "Human decisions").

Analyst defaults, accepted by the gatekeeper:
- A working session with the no-activity signal keeps the green band.
- A session that already waits when the page loads has the amber card, but no pulses and no notice.
- If the user opens a waiting session and leaves it without an answer, the card becomes fully amber. The notice does not come back for that request.
- A new request of the same session starts the pulses and the notice again.
- The system notifications keep their texts of today. This is an exception to [session_notifications.md](session_notifications.md), line 45, which asks for the wording of the card.
- A request does not show the hidden list by itself ([joined_list.md](joined_list.md), line 71).

## Risks

- The notice can stay for a long time over the terminal and cover part of its text.
- The signal depends on how Vexel reads the state of a session. If it misses a request, no band, card or notice shows it.
- The texts of the card and of the system notifications have had the same wording until now. A change to one can change the other by mistake.

## Scope

In scope:
- The state band, the amber card and its pulses, the notice in the window, and the text for questions.
- The PC interface and the phone interface.
- The update of the tests that these changes affect.

Out of scope:
- System notifications, sound, tray and remote notifications (ntfy), texts included.
- An answer to Claude from the card or from the notice: "Reply" only opens the session.
- A notice for the end of a turn or of a session.
- The order, groups, filters and other content of the cards.
- A new setting for the band, the pulses or the notice.
