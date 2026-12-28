---
request_slug: joined_list
date: 2026-12-28
type: evolution
size: ordinary
reference: .wall-e/analysis/unified_ui.md
---

# Analysis — A joined list that can be hidden

## Request

> La barra che contiene la sezione dei progetti è un po' scarna, sembra lì in uno spazio vuoto. Hai una proposta per migliorarla un pochino? Mi riesci a fare un mock?

> Attieniti adesso alle modifiche CSS, non mi aggiungere elementi in più alla grafica.

> Preferisco di più la B e poi aggiungermi un'opzione che praticamente fa scomparire la sezione di mezzo, quella progetti e sessioni, e rimane soltanto terminale e la barra laterale per risparmiare spazio.

"La B" is the mock in `.wall-e/mockups/joined_list/`. Every later phase must open its pictures:
- `sessions.png` → the session list.
- `projects.png` → the project list.
- `hidden.png` → the list hidden.

The `.html` files with the same names show the same screens. The data is invented.

## Reference

[unified_ui.md](unified_ui.md) → the current structure of the PC interface: a navigation column, a list, and the open session.
[session_list_width.md](session_list_width.md) → the width of the list. It left the hiding of the list out of scope (line 143).

Changes:
- The navigation column and the list stand in one frame.
- The project rows lose their borders. The session cards take a new look.
- New: the user can hide the list and show it again.

## Summary

On the PC interface, give the session list and the project list the look of the mock. Let the user hide the list, so that only the navigation column and the open session stay.

## Requirements

### Functional

Look of the list
- The navigation column and the list must stand in one frame, with a line between them.
- A line must divide the title, the search and the filters from the rows, in both lists.
- Every session card must have a border and a fill. The card of the open session must have a fill and a border of its own. (Changed by the human on 2026-12-28, see below.)
- The project rows must have no frame around them and no lines between them.
- The Light, Dark and Dark Blue themes and both window looks must get the new style.
- The new style must not change any text, order or function of the lists.
- These must stay easy to recognize without the border: the session states, the cards that need input, hover, keyboard focus, favorites, "Folder not found" and the group headings.
- The open session must stay distinct from a card under the pointer and from a card with the focus.

Hiding the list
- A small button at the right of the title "Sessions" or "Projects" must hide the list.
- A click on the active entry of the navigation column, "Sessions" or "Projects", must hide the list too.
- With the list visible, a click on the other entry must change the list, as today.
- With the list hidden, the navigation column must keep its place and its own frame, as in `hidden.png`.
- With the list hidden, the area of the session must take the free room, also when no session is open.
- Claude Code must receive the new terminal size after the list hides and after it shows again.
- Hiding or showing the list must not close or change the open session, its scroll position or its side panel.
- With the list hidden, no entry of the navigation column must look active.
- The badge with the number of sessions that need input must stay on "Sessions".

Showing the list
- With the list hidden, a click on "Sessions" or "Projects" must show that list.
- The list must come back with the width it had.
- The filters and the search text must be the same as before the list was hidden, unless the page was reloaded.
- A shortcut or an action that needs the list must show it, or must work without it. Examples are the shortcut that moves the focus to the session list, and a rename that happens in the card.
- The shortcuts that open a session must work with the list hidden, in the same order as with the list visible.
- Any other event, such as a new session or a request for input, must not show the list by itself.

Saved choice
- The hidden or visible state must stay after a reload and after a restart, on that device.
- With no saved choice, the list must be visible.
- On start, the saved state must show from the first frame, with no jump.
- Hiding the list must not change its saved width.

### Non-functional

- The hide button and the two entries must work with the keyboard and show a visible focus.
- When the list hides while the focus is inside it, the focus must move to the entry of that list in the navigation column.
- The hide button must have the accessible name and the tooltip "Hide the list", as in the mock.
- The entries must tell assistive technology whether their list is visible.
- Text and state colours must meet WCAG 2.2 AA contrast on the new backgrounds, in the three themes.

## Human decisions after the first version

2026-12-28, after the human tried it:
- Hiding and showing the list must have a modern transition effect. It follows the rules of [ui_transitions.md](ui_transitions.md): short, off with reduced motion, and it never blocks input.
- The session area and the block at its left must have the same shadow. Solution: neither has one.
- The sessions that are not open must keep a card with its border and its background. The mock shows them without.

## Assumptions

Gatekeeper decisions, not human decisions:
- The hide button is the only new element. It serves the option that the human asked for.
- The human's rule "CSS only, no more elements" still holds for the look of the list.
- The state is kept on the device, as the width is.
- The change is for the PC interface only. The phone interface does not change.
- There is no new shortcut.

Analyst defaults:
- The mock decides the look of the frame, the lists and the hide button only. What it leaves out stays as [unified_ui.md](unified_ui.md) says, for example the pencil, "Reply", the clickable star and the "Subagents" button.
- One saved state covers both lists, because they use the same place.
- The list does not come back by itself, because the user hid it to save room. The badge and the alerts still show a request for input.
- The drag of the edge does not hide the list. The width keeps its limits.

## Risks

- A click on the active entry does something new. A user who clicks it by habit hides the list, and a second click brings it back.
- Without borders, neighbouring cards can be hard to tell apart, mostly in the Light theme.
- Each change of width makes Claude Code draw its screen again, so the terminal can flicker for a moment.

## Scope

In scope:
- The new look of the session list and the project list on the PC interface.
- Hiding and showing the list, and the saved state.
- The update of the tests that these changes affect.

Out of scope:
- The phone interface.
- Hiding the navigation column, the top bar or the footer.
- A new shortcut or a new setting for the hidden list.
- The look of the open session, the windows and the menus.
- New information or new actions in the lists.
