---
batch: open-session
feature: Open session
closed_req: [REQ-16, REQ-45, REQ-46, REQ-47, REQ-48, REQ-49, REQ-50, REQ-51, REQ-52, REQ-53, REQ-54, REQ-55, REQ-56]
depends: [navigation]
---

# Batch — Open session

Requirements → `.wall-e/plans/plan-unified_ui/requirements.md`.

**The mock gives look and layout only.** The behaviour of every existing function stays as the module specs say. Never infer it from the script of the mock. A menu entry runs the existing function exactly as today.

## Mock to open

File: `.wall-e/mockups/unified_ui/mock.html`. The table "What in the mock does not hold" of `.wall-e/analysis/unified_ui.md` outranks it. The text inside the terminal is an example: do not build it.

| For | Selectors and functions | Pictures |
|-----|-------------------------|----------|
| Frame and header | `.main`, `.mh`, `.mh .lab`, `.back`, `.mctx`, `.btn.warn`; markup in function `main` | `desktop-and-phone.png` |
| Search row | `.seek` | — |
| Footer | `.foot`, `.step`; markup in function `step` | `desktop-and-phone.png` |
| "⋯" menu | `.ov.pop`, `.pop .sheet`, `.li`, `.li.bad`; markup in `V.more`, place in function `over` | `desktop-light-menu.png`; `phone.png`, fifth screen |
| Ended session | the buttons with `data-a="again"` in `main` | — |

## What this batch builds

- **Menu** → the shared "⋯" menu: near its button on the PC interface, a sheet on the phone interface. Batch projects-and-start uses it too.
- **Session menu** → the content of the "⋯" menu of an open session.
- **Rename window** → a small window with today's name field, for when the card is not on screen.
- **Resume session button** → today's "Resume" of the card, shown in an open hosted session that has ended.

## Decisions

- **"Interrupt".** It shows in every state except ended, also when the state is not known yet. The mock shows it only while Claude runs: do not copy that.
- **"Terminate session".** Today's rule and dialog: it asks only when Claude is working, else the session stops at once. The session then stays open as ended, also on the phone. Its busy state and its error stay visible after the menu closes. The shortcut `stop` works with the menu closed.
- **"Rename session".** On the PC interface, with the card on screen, it does what the shortcut does today: the name editor opens in the card. Otherwise the rename window opens, with the same field, limit, request and error.
- **"Resume session".** It shows when the card offers "Resume". It sends the same request, with the same warning and errors. An external session keeps "Resume here" and gets no second button.
- **Menu behaviour.** Esc and a click outside close it. The arrow keys move in it, and the focus returns to "⋯".
- **Terminal frame.** The frame of the mock goes around the whole session. The terminal has no frame of its own, and shows its focus with a ring inside its area.
- **Search.** It is a row under the header, with its field, count, next, previous and close. It shows on hosted sessions only, as today.
- **External header.** Name, state, label, "Read-only", Git, Subagents, "Resume here", "⋯".
- **Phone, external session.** The mock has no footer there. A block at the bottom holds "Open in Another Terminal" and "Resume here".
- **Reload.** In the installed app on the phone interface, it stays in the header, before "⋯", hosted and external.
- **Git and Subagents.** They keep today's panels here. On the phone the menu entry "Git changes" opens today's panel, and shows when the Git button shows today.
- **Subagents on the phone.** The new header has no Subagents button. Until batch git-and-subagents, the phone menu has a "Subagents" entry, so nothing is lost.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | create | web, shared menu area | The menu: place near its button, sheet on the phone, focus, keys, close rules, open and close effects. | REQ-18, REQ-19, REQ-48 | — |
| INT-2 | modify | `src/web/sessions/SessionHeader.tsx` | One row in both interfaces, with the order of the mock. On the phone: back, state dot, name, context percentage when known, reload in the installed app. | REQ-16, REQ-45, REQ-46 | — |
| INT-3 | create | web, sessions area | Session menu: rename, terminate; on the phone also label, path, "Git changes", text size, tokens and cost. | REQ-48, REQ-49, REQ-50 | INT-1, INT-2 |
| INT-4 | create | web, sessions area | Rename window with today's name field and rules. | REQ-48 | INT-3 |
| INT-5 | modify | `src/web/sessions/StopSessionButton.tsx` | Run the same action from the menu, with today's confirmation rule, busy state, error, result and shortcut. | REQ-49, REQ-51 | INT-3 |
| INT-6 | create | web, sessions area | "Resume session" button of an open ended hosted session, on the action of the card. | REQ-52 | — |
| INT-7 | modify | `src/web/sessions/SessionView.tsx`, `src/web/sessions/TerminalSearchBox.tsx` | New frame, search row, and "Interrupt" in both forms. The terminal fits again after each change. | REQ-47, REQ-55, REQ-92 | INT-2 |
| INT-8 | modify | `src/web/sessions/SessionFooter.tsx`, `src/web/sessions/SessionFigures.tsx`, `src/web/sessions/TerminalZoomControls.tsx` | Footer of the mock on the PC interface: path, context bar, tokens, cost, text size. No footer on the phone interface. | REQ-53 | INT-7 |
| INT-9 | modify | `src/web/sessions/terminal-font-size-store.ts` | Default 13px. The range and a saved size stay. | REQ-56 | — |
| INT-10 | modify | `src/web/external/ConversationView.tsx`, `src/web/external/ConversationBody.tsx`, `src/web/external/ResumeHereButton.tsx` | New header, menu, footer and phone block of an external session. | REQ-16, REQ-54 | INT-3 |

## What must stay

- Reconnection every 2 seconds with its message, input kept while the connection opens, links with Ctrl or Cmd click and their tooltip, file drop, zoom keys and terminal shortcuts.
- The button in the text size control that brings back the default size.
- The four token counts in the tooltip, the "incomplete" mark of the cost, and the warning colours of the context.
- The full label in a tooltip when the header cuts it.
- "Read-only" on an external session, "N new messages", full content of tool calls.
- Phone: swipe to scroll, no focus at open, no autocorrection in the terminal, the key bar of today until the next batch.
- The shortcut `resume` runs once. The card already owns it, so the new button does not answer it.

## Tests that change by design

- Header height, order of its buttons, and "Terminate" reached through the menu (e.g. `header-footer`, `open-session`, `open-session-external`, `stop-session`, `studio-dark`).
- Place of the search controls, terminal frame and margins (e.g. `terminal-search`, `terminal-panel`, `termination-margins`).
- Default text size and what follows from it: rows, columns, labels (e.g. `font-zoom`, `terminal-width`).
- Phone header with one row, no footer, figures in the menu (e.g. `phone-screen`, `installed-app`).

The confirmation rule, the result of a terminate, the shortcuts (e.g. `session-action-shortcuts`) and the presence of the reload button must pass unchanged.

## Quality to check here

REQ-87 to REQ-93 on the open session, hosted and external, and on the menu, on both interfaces. Check the phone header at 320px of width, with the reload button: the name shrinks first, and no button is cut.

## Human acceptance

### Scenario: the user terminates a session from the "⋯" menu

- REQ → REQ-45, REQ-49, REQ-51
- Given → Claude is working in a hosted session open on the PC
- When → the user chooses "Terminate session" in "⋯" and confirms
- Then → the session ends and stays open as an ended session

### Scenario: the user terminates an idle session

- REQ → REQ-49, REQ-51
- Given → an idle hosted session is open on the phone
- When → the user chooses "Terminate session" in "⋯"
- Then → the session ends at once and stays on screen as an ended session

### Scenario: the user interrupts Claude

- REQ → REQ-47
- Given → Claude is working in the open session
- When → the user presses "Interrupt"
- Then → Claude stops and the session becomes idle

### Scenario: the user renames the open session

- REQ → REQ-48
- Given → a session is open on the phone
- When → the user chooses "Rename session" in "⋯", writes a name and confirms
- Then → the session has the new name in the list

### Scenario: the phone menu holds what the header does not show

- REQ → REQ-46, REQ-50
- Given → a session of a Git project is open on the phone
- When → the user opens "⋯"
- Then → a sheet shows the label, the path, "Git changes", the text size, the tokens and the cost

### Scenario: the user reloads the installed app

- REQ → REQ-16
- Given → a session is open in the installed app, in portrait
- When → the user taps the reload button in the header
- Then → the page loads again, and a phone browser shows no such button

### Scenario: the user resumes an ended session

- REQ → REQ-52, REQ-53
- Given → an ended session whose card offers "Resume" is open on the PC, with its path, figures and text size in the footer
- When → the user presses "Resume session"
- Then → the session runs again and is the open one

### Scenario: the user reads an external session

- REQ → REQ-54
- Given → a session runs in another terminal
- When → the user opens it on the phone
- Then → the conversation shows read-only, with "Open in Another Terminal" and "Resume here"

### Scenario: the user searches in the terminal

- REQ → REQ-55, REQ-56
- Given → a hosted session is open, with the text at 13px
- When → the user opens the search and types a word
- Then → the matches are marked, with their count and the next and previous buttons
