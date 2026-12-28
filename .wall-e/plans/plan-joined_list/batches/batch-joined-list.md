---
batch: joined-list
feature: A joined list that can be hidden
closed_req: [REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-6, REQ-7, REQ-8, REQ-9, REQ-10, REQ-11, REQ-12, REQ-13, REQ-14, REQ-15]
depends: []
---

# Batch — Joined list

Open the pictures of the mock first, in `.wall-e/mockups/joined_list/`:
- `sessions.png` → the session list.
- `projects.png` → the project list.
- `hidden.png` → the list hidden.

The `.html` files with the same names hold the sizes. The mock leaves out some parts: the pencil, "Reply", the star of a session, "Subagents". They stay.

## What this batch builds

- **Saved list state** → keeps on the device whether the list is hidden.
- **Hide button** → the "Hide the list" button, the same in both lists.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/web/styles.css`, `src/web/theme/windows11.css` | One frame around the navigation column and the list, with the dividing lines. With the list hidden, the column has the frame alone. | REQ-1, REQ-3, REQ-8 | — |
| INT-2 | modify | `src/web/styles.css`, `src/web/theme/windows11.css` | Session cards with no border and no state bar, project rows with no frame and no lines. Distinct styles for open, hover and focus. | REQ-2, REQ-3, REQ-4, REQ-5 | — |
| INT-3 | modify | `src/web/phone-layout.css` | Keep today's look on the phone interface, where INT-1 and INT-2 change a style that it builds on. | REQ-15 | INT-1, INT-2 |
| INT-4 | create | frontend, app area, near the list width | The saved list state: visible by default, kept in the browser storage apart from the width. It still works when the storage does not. | REQ-13 | — |
| INT-5 | create | frontend, app area | The hide button, with its icon in the icon set. | REQ-6, REQ-14 | — |
| INT-6 | modify | `src/web/AppLayout.tsx` | Hide the list and its resize edge by the saved state, from the hide button and from the entry of the visible list. The phone interface neither reads nor changes the state. | REQ-6, REQ-7, REQ-8, REQ-9, REQ-12, REQ-13, REQ-15 | INT-4, INT-5 |
| INT-7 | modify | `src/web/AppLayout.tsx` | Show the list from an entry and from the "Focus the list" shortcuts. When the list hides around the focus, move the focus to its entry. | REQ-10, REQ-11, REQ-14 | INT-6 |
| INT-8 | modify | `src/web/NavigationRail.tsx` | With the list hidden, no entry is active and the badge stays. On the PC interface each entry exposes whether its list is visible. | REQ-8, REQ-12, REQ-14 | — |
| INT-9 | modify | `src/web/folders/ProjectList.tsx` | The hide button in the title row. The search text survives hiding and showing. | REQ-6, REQ-10 | INT-5 |
| INT-10 | modify | `src/web/sessions/SessionList.tsx` | With the list hidden, the shortcuts rename, resume and dismiss act on the open session, whichever list showed last. | REQ-11 | INT-6 |

## Points to watch

Look:
- The list keeps its width, its limits and the 700 px of the main area. The new lines take their room inside the frame, so the width store does not change.
- The frame must not cut the tooltips of the navigation column, nor the focus rings.
- The line under the filters also shows while a list loads, is empty or has an error.
- In Light, the hover fill and the fill of the open card are almost the same colour. Check that the two are easy to tell apart.
- The theme tokens already reach AA on the surface of the list and on both fills. A new colour must be checked.
- In Dark Blue, the focus ring of the open card leaves room for a border that no longer exists.
- `.list-card` serves the windows and the Git panel too. It does not change.

Hiding:
- "Focus the list" (Alt+L, and Ctrl+Shift+L in the terminal) uses the same function as the entry "Sessions" today. It must always show the session list, never hide it.
- A hidden list is out of the Tab order and of the accessibility tree.
- The state comes from the storage in the first render, as the width does. No script in the page head is needed.
- The open session stays mounted. The terminal already fits a new box and sends its size.
- The project list opens again with a new instance at each press today, which empties its search.

Shortcuts with the list hidden:

| Shortcut or action | Result |
|--------------------|--------|
| Focus the list | It shows the session list and focuses a row |
| Previous, next, position 1 to 9, next that needs input | They already use the whole list and its order |
| Rename, by shortcut or from the "⋯" menu | The rename window that exists today for a session with no card |
| Resume, Dismiss | They run with no card, as today when a filter hides the card. An error must show on the screen, not in the hidden list |
| Every other shortcut | It does not need the list |

## Tests

Change by design:
- `e2e/page-frame.spec.ts` → the three tests on "Sessions" that moves the focus to the list. They press the entry of the visible list, which now hides it.
- `e2e/project-search.spec.ts` → the second half of the test on the empty search, with the new press of "Projects".
- `e2e/external-sessions.spec.ts` → the check on the solid card border goes. It is a detail of the look.
- Any other test that presses the entry of the visible list twice, or expects a border or the state bar.

A failing test on any other behaviour is a regression.

Limits:
- One fact, one test, at one level. No test on the look: the gatekeeper compares screenshots with the mock, and the phone interface before and after.
- The batch is the last of the plan. The closing run is the complete browser e2e suite and the whole unit suite, once, one after the other. At most 3 Playwright workers and 4 Vitest workers.
- The Electron group does not run. Only the human starts it.

## Human acceptance

### Scenario: The user hides the list and gets more room for the terminal

- REQ → REQ-6, REQ-8, REQ-9, REQ-12
- Given → a session is open beside the session list, and another session needs input
- When → the user presses "Hide the list"
- Then → the terminal fills the free room with the same session, and only the navigation column stays at its left
- And → "Sessions" is not active and still shows its badge

### Scenario: The user hides and shows the project list from the navigation column

- REQ → REQ-7, REQ-10
- Given → the project list shows, with a search text and the filter "Favorites"
- When → the user clicks "Projects" twice
- Then → the list goes, then comes back with the same width, search text and filter

### Scenario: The list stays hidden after a reload

- REQ → REQ-13
- Given → the list is hidden
- When → the user reloads the page
- Then → the page shows with the list hidden from the start
- And → the list has its old width when the user shows it again

### Scenario: The user works from the keyboard with the list hidden

- REQ → REQ-11, REQ-14
- Given → the focus was in the session list when the user hid it, and it is now on "Sessions"
- When → the user presses the shortcut "Focus the list"
- Then → the session list shows and one of its rows has a visible focus

### Scenario: The user renames the open session with the list hidden

- REQ → REQ-11
- Given → a session is open and the list is hidden
- When → the user presses the shortcut "Rename the open session"
- Then → a window with the session name opens, and the list stays hidden

### Scenario: The user reads the lists in the new look

- REQ → REQ-1, REQ-2, REQ-3, REQ-4, REQ-5
- Given → sessions in different states, one of them open, in any theme and window look
- When → the user moves the pointer over another card
- Then → the open card, the card under the pointer and each state are easy to tell apart, in one frame as in the mock

### Scenario: The phone interface does not change

- REQ → REQ-15
- Given → a phone in landscape with the list hidden
- When → the user turns the phone to portrait
- Then → the phone interface shows its lists as before this change
