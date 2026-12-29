---
slug: joined_list
date: 2026-12-28
spec: .wall-e/analysis/joined_list.md
status: validated
---

# Requirements — A joined list that can be hidden

- "The list" → the session list or the project list, whichever shows beside the navigation column.
- "The entry of a list" → "Sessions" or "Projects" in the navigation column.
- "The mock" → `.wall-e/mockups/joined_list/`. It gives the look of the frame, the lists and the hide button only.
- REQ-1 to REQ-14 concern the PC interface. A phone in landscape shows it too, also in the installed app.

## Feature: A joined list that can be hidden

| ID | Requirement |
|----|-------------|
| REQ-1 | The navigation column and the list stand in one frame with a line between them, and in both lists a line divides the title, the search and the filters from the rows. |
| REQ-2 | Every session card has a border and a fill, those of the open session are different from the others, and project rows have no frame around them and no lines between them. |
| REQ-3 | The new look is in the three themes and in both window looks, and it changes no text, order or function of the lists. |
| REQ-4 | Session states, cards that need input, hover, keyboard focus, favorites, "Folder not found" and group headings stay easy to recognize, and the open session stays distinct from a card under the pointer and from a card with the focus. |
| REQ-5 | Text and state colours meet WCAG 2.2 AA contrast on the new backgrounds, in the three themes. |
| REQ-6 | A small button at the right of the title "Sessions" or "Projects", with the accessible name and the tooltip "Hide the list", hides the list. |
| REQ-7 | A click on the entry of the visible list hides the list, and a click on the other entry changes the list as today. |
| REQ-8 | With the list hidden, the navigation column keeps its place and has its own frame, no entry looks active, and the session area takes the free room, also with no open session. |
| REQ-9 | Hiding or showing the list does not close or change the open session, its scroll position or its side panel, and Claude Code receives the new terminal size each time. |
| REQ-10 | With the list hidden, a click on an entry shows its list, with the width, the filters and the search text it had before. A reload clears the filters and the search text, as today. |
| REQ-11 | With the list hidden, a shortcut or an action that needs the list shows it or works without it, and the shortcuts that open a session follow the same order as with the list visible. |
| REQ-12 | No other event shows the list, and the badge with the number of sessions that need input stays on "Sessions". |
| REQ-13 | The hidden or visible state is saved on the device, holds from the first frame after a reload or a restart, is visible with no saved choice, and never changes the saved width. |
| REQ-14 | The hide button and the two entries work with the keyboard and show a visible focus, the focus moves to the entry of the list when the list hides around it, and each entry tells assistive technology whether its list is visible. |
| REQ-15 | The phone interface keeps its look and behaviour, whatever the saved state. |

## Assumptions

Planner defaults, for the gatekeeper to validate:

- **State bar.** The coloured bar at the left edge of a session card goes, as in the mock. The dot and the pill with its name still show the state.
- **Request box.** The amber box of a card that needs input stays, although the mock shows only its text. Reason: it keeps these cards easy to recognize (REQ-4).
- **Focus after showing (REQ-10).** It goes to a row of the list, as a click on an entry does today.
- **Search text (REQ-10).** It stays only when the same list hides and comes back. A change from "Sessions" to "Projects" still opens an empty search, as today.
- **Filter (REQ-10).** A session started or resumed while the list is hidden still sets the filter to "All", as today.
- **Scroll position (REQ-9).** It is kept as today when the user changes the list width: the text can wrap again at the new width.
- **Rename, resume and dismiss shortcuts (REQ-11).** With the list hidden they work without it. With the project list visible they do nothing, as today.
- **A second press of "Projects".** Today it empties the search and loads the list again. Now it hides the list (REQ-7).
