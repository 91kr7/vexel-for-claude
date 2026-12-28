---
batch: session-list
feature: Session list
closed_req: [REQ-22, REQ-23, REQ-24, REQ-25, REQ-26, REQ-27, REQ-28, REQ-30, REQ-31, REQ-32, REQ-33, REQ-34, REQ-35]
depends: [navigation, open-session]
---

# Batch — Session list

Requirements → `.wall-e/plans/plan-unified_ui/requirements.md`. The filters are new. The cards change their look only, and the server does not change.

**The mock gives look and layout only.** What a card shows in each state, and when its buttons show, stays as the module specs say. Never infer it from the script of the mock.

## Mock to open

File: `.wall-e/mockups/unified_ui/mock.html`. The table "What in the mock does not hold" of `.wall-e/analysis/unified_ui.md` outranks it.

| For | Selectors and functions | Pictures |
|-----|-------------------------|----------|
| Filters | `.lh`, `.chips`, `.chip`; function `list`, `A.f` | `desktop-and-phone.png` |
| Cards | `.rows`, `.rows h3`, `.card` and its states, `.open`, `.lab`, `.say`, `.ask`, `.meta`, `.bar`, `.star`; markup in function `rows` | `desktop-and-phone.png`, `desktop-light-menu.png` |
| Empty list | `.none` | — |
| Phone | the `.card`, `.chip` and `.rows` rules inside `@container app (max-width:600px)` | `phone.png`, first screen |

The mock shows a text of Claude on an idle card, and a command in the request. Today's cards show neither, and the new ones do not either.

## What this batch builds

- **Session filter** → the four filters with their counts, and the choice of the page.

## Decisions

- **Meaning of the filters.** "Needs input" → state `needs_input`. "Running" → state `working`. An idle session stays in the group "Running" and is not in the filter "Running". Each count covers the whole list.
- **Life of the filter.** It lives in the page. It survives a change between Sessions and Projects, and a reload brings back "All". Only a session started or resumed in this page resets it.
- **Head of the list.** The "N need input" pill goes, because it has no action. The "Needs input" filter keeps its role of status for assistive technology.
- **Place of today's data in the card of the mock.**
  - `.ask` → today's request line: the tool, or the label when the tool is not known, and the time.
  - `.say` → today's latest text, only while the session is at work.
  - `.bar` → today's context percentage, with its warning colours. No percentage → no bar.
  - Under the text → today's running tool, no-activity signal and moving bar, in the new style.
- **Buttons of the card.** The rules on when the star, the pencil, "Resume" and "Dismiss" show do not change: on the PC an unmarked star and the others need a hover or the keyboard focus, and on the phone they always show. The pencil is at the right end of the label row, and the ended actions are in the last row.
- **Shortcuts.** Previous, next, position and "Next session that needs input" use the whole list, in today's order, also with a filter on. Rename, resume and dismiss act on the open session also when the filter hides its card. Then rename opens the rename window of batch open-session, and the other two do what the card does. In the Projects view these three do nothing, as today. One key press acts once.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | web, sessions area | Filter rule, counts and row of filter buttons, with the pressed state readable without colour. | REQ-22, REQ-23, REQ-24 | — |
| INT-2 | modify | `src/web/sessions/SessionList.tsx`, `src/web/sessions/StateBadge.tsx`, `src/web/sessions/ProgressBar.tsx` | Cards in the layout of the mock, with today's content in every state, "Reply" included. | REQ-28, REQ-30, REQ-31, REQ-33 | — |
| INT-3 | modify | `src/web/sessions/SessionList.tsx` | Show the filtered groups, and a message when the filter has no session. A change of filter plays no cascade. | REQ-24, REQ-25 | INT-1, INT-2 |
| INT-4 | modify | `src/web/sessions/FavoriteButton.tsx`, `src/web/sessions/SessionNameEditor.tsx`, `src/web/sessions/EndedEntryActions.tsx` | New place and look of star, pencil, "Resume" and "Dismiss". On the phone each has a 44px touch area. | REQ-32, REQ-89 | INT-2 |
| INT-5 | modify | `src/web/AppLayout.tsx`, `src/web/sessions/NeedsInputCounter.tsx` | Hold the filter, reset it after a start or a resume, keep the open session when its card is hidden. Remove the pill, keep the count of the badge. | REQ-26, REQ-27 | INT-1 |
| INT-6 | modify | `src/web/sessions/SessionList.tsx` | Drag and drop with the filter "All" only. A filter never changes the saved order. | REQ-24, REQ-34 | INT-3 |
| INT-7 | modify | `src/web/AppLayout.tsx`, `src/web/sessions/SessionList.tsx`, `src/web/sessions/EndedEntryActions.tsx` | Keep rename, resume and dismiss by shortcut when a filter hides the card of the open session. | REQ-35 | INT-5 |

## What must stay

- The four groups, their order and the saved order inside each.
- The chip "External" on an external card that needs input, with no "Reply".
- The "incomplete" mark of the cost, and the tooltips.
- The running-elsewhere warning at a resume, and the errors under the card.
- Loading and "Connection to the server lost" states.
- The cascade at the first show, the slide of a new card, the fade of a removed one.

## Tests that change by design

- Look, lines and sizes of the cards, and place of their buttons (e.g. `session-cards`, `session-entries`, `list-cards`, `list-polish`, `session-list`, `favorite-session`, `rename-pencil`).
- No pill at the head of the list (e.g. `studio-dark`, `layout`).
- Percentage drawn also as a bar (e.g. `context-occupancy`).

With the filter "All", every test of content, order, drag and shortcuts must pass unchanged (e.g. `latest-text`, `running-tool`, `stall-signal`, `drag-reorder`, `fixed-order`, `navigation-shortcuts`, `session-action-shortcuts`, `dismiss-resume`).

## Quality to check here

REQ-87 to REQ-93 on the list, at every list width from 180 to 480px and on the phone. Check the last card above the bottom bar.

## Human acceptance

### Scenario: the user finds the session that needs input and replies

- REQ → REQ-22, REQ-23, REQ-30, REQ-31
- Given → several sessions run, and one asks for a permission
- When → the user chooses the filter "Needs input" and presses "Reply" on the card
- Then → the card has shown the tool that waits for the permission, and its session opens

### Scenario: a filter does not close the open session

- REQ → REQ-24, REQ-26
- Given → an idle session is open, with the filter "All"
- When → the user chooses "Running"
- Then → only the working sessions show, in their groups, and the idle session stays open

### Scenario: a filter with no session

- REQ → REQ-25
- Given → no session is a favourite
- When → the user chooses "★"
- Then → the list says that there is no session

### Scenario: a new session brings back the whole list

- REQ → REQ-27
- Given → the filter is "Needs input"
- When → the user starts a new session
- Then → the filter is "All" and the new session is in the list

### Scenario: the cards show what they show today

- REQ → REQ-28, REQ-33
- Given → one session is idle and one is at work
- When → the user looks at the list
- Then → the card at work shows its running tool and its latest text, and the idle one shows neither
- And → both show the context percentage with its bar

### Scenario: the user manages an ended session

- REQ → REQ-32
- Given → an ended session is in the list
- When → the user presses "Dismiss" on its card
- Then → the card leaves the list

### Scenario: the user reorders the sessions

- REQ → REQ-34
- Given → the filter is "All", and a group has two sessions
- When → the user drags the second card above the first
- Then → the order changes, and dragging is not possible with another filter

### Scenario: the shortcuts work with a filter

- REQ → REQ-35
- Given → the filter "★" hides the card of the open session
- When → the user presses the shortcut that renames the open session
- Then → the name field opens
- And → the shortcut "Next session" opens the same session as with the filter "All"
