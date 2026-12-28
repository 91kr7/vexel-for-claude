---
slug: unified_ui
date: 2026-12-26
spec: .wall-e/analysis/unified_ui.md
status: validated
---

# Requirements — One interface for desktop and phone

- "The mock" is `.wall-e/mockups/unified_ui/mock.html` with its six pictures. It gives look and layout only. The table "What in the mock does not hold" of the spec outranks it.
- "As today" → the behaviour that the module specs in `.wall-e/modules/` describe.
- "The phone interface" shows when the window is at most 600px wide and touch is the main pointer. "The PC interface" shows in every other case. This is today's rule.
- "Window" → New session, Resume, Settings, the name prompts and the confirmations. "Menu" → the plan usage and the two "⋯" menus. "Sheet" → the form that a window or a menu takes on the phone interface.
- "Hosted" → a session that runs in Vexel. "External" → a session that runs in another terminal.
- "Open request" → a permission request or a question of Claude that has no answer yet.
- "Open panel" → a list or a panel of Claude Code on the screen of a session with no open request, for example `/resume`. The field cannot send there either.
- "The installed app" → Vexel installed on the Android phone. "The status bar" → the Android bar with the clock, the notifications and the battery.
- REQ-29, REQ-36 and REQ-84 are not used. They fell with the human decision on the behaviour.
- **Fix of 2026-12-26** → it changes the wording of REQ-13, REQ-16, REQ-17, REQ-46, REQ-63, REQ-74 and REQ-75, and adds REQ-94 to REQ-104. It concerns the phone only.

## Feature: Themes and shared style

| ID | Requirement |
|----|-------------|
| REQ-1 | Light, Dark and Dark Blue take the colours of the mock, the terminal background included, and the terminal text stays readable on it. |
| REQ-2 | The current fonts of Vexel stay. |
| REQ-3 | The Windows 11 look stays available, with its own font, corners and window buttons on the new layout. |
| REQ-4 | Windows, menus and sheets have a 60% opaque surface with an 8px blur. |
| REQ-5 | A window or a sheet shows a dark layer with no blur over the page behind it. |
| REQ-6 | Buttons, fields, cards, pills, status dots, badges and progress bars take their shape, size and spacing from the mock. |
| REQ-7 | Login, error, empty and loading states, notices and toasts use the same style, although the mock does not show them. |

## Feature: Structure and navigation

| ID | Requirement |
|----|-------------|
| REQ-8 | On the PC interface, a column on the left holds "+", "Sessions", "Projects" and "Resume", with "Settings" at the bottom. |
| REQ-9 | "Sessions" has a badge with the number of sessions that need input, hidden at zero. |
| REQ-10 | On the PC interface, the session list or the project list stands beside the open session. |
| REQ-11 | A change between "Sessions" and "Projects" changes the list only, and the open session stays open. |
| REQ-12 | The list stays resizable, and its default width is 316px. |
| REQ-13 | On the phone interface, the navigation is a bar with the same five entries and "+" in the middle, attached to the left, right and bottom edges of the screen. |
| REQ-14 | On the phone interface, the list and the open session are two views: a tap on a session opens it, and a back button returns to the list. |
| REQ-15 | On the phone interface, the bottom bar does not show inside an open session. |
| REQ-16 | Reload shows in the installed app only: as a button where it shows today, and in an open session on the phone interface only as an entry of the "⋯" menu that does the same. |
| REQ-17 | In a browser page, a phone in landscape shows the PC interface. |
| REQ-94 | In the installed app, the status bar has the colour of the top of the Vexel screen in each theme, with a readable clock and icons. |
| REQ-95 | After a change of theme, the status bar takes the new colour, at the latest when the installed app opens again. |
| REQ-96 | The installed app stays in portrait when the phone rotates. |
| REQ-97 | On the phone, the zoom gesture does not enlarge the page, whatever the user touches, in the installed app and in a browser page, in portrait and in landscape. |

## Feature: Windows, menus and plan usage

| ID | Requirement |
|----|-------------|
| REQ-18 | On the PC interface, windows open centred, and menus open near the button that opens them. |
| REQ-19 | On the phone interface, every window and every menu rises from the bottom as a sheet. |
| REQ-20 | The top bar has a plan usage button in the style of the mock, with no figure. |
| REQ-21 | The plan usage view keeps the rules of `usage_limits.md`: one read at each opening, every limit with its percentage, bar and reset time, and the "not available" state. |

## Feature: Session list

| ID | Requirement |
|----|-------------|
| REQ-22 | The list has the filters "All", "Needs input", "Running" and favourites (★), and the first three show their count. |
| REQ-23 | "Needs input" and "Running" select hosted and external sessions by state, and an idle session is not in "Running". |
| REQ-24 | A filter keeps the groups and their order. |
| REQ-25 | A list or a filter with no session says so. |
| REQ-26 | A filter never closes the open session. |
| REQ-27 | A new or resumed session brings the filter back to "All". |
| REQ-28 | Each card shows in each state the content it shows today, in the layout of the mock, and the context bar draws today's percentage. |
| REQ-30 | A card that needs input shows the request detail that it shows today. |
| REQ-31 | "Reply" shows on the cards where it shows today, and opens the session. |
| REQ-32 | Each card keeps its star and its pencil, and an ended card keeps "Dismiss" and "Resume", all with today's rules. |
| REQ-33 | The card of a session at work keeps the running tool, the latest text and the no-activity signal. |
| REQ-34 | Drag and drop still reorders the sessions inside a group, with the filter "All" only. |
| REQ-35 | Every keyboard shortcut works as today, whatever filter is on, also when the filter hides the card of the open session. |

## Feature: Project list

| ID | Requirement |
|----|-------------|
| REQ-37 | The list has the filters "All" and "Favorites", which combine with the search. |
| REQ-38 | Favourite projects stay at the top. |
| REQ-39 | Each row shows the project, its path, its last activity, a clickable star and a "⋯" button, laid out as in the mock. |
| REQ-40 | The "⋯" menu has "New session", "Resume a session", the favourite action and "Remove from the list". |
| REQ-41 | The remove action is only in the "⋯" menu, and does what it does today. |
| REQ-42 | A click on the row, or "New session" in its menu, asks for the session name before the start. |
| REQ-43 | "Resume a session" opens the Resume window as it opens today, with no search set. |
| REQ-44 | A project whose folder no longer exists still says so, and cannot start a session. |

## Feature: Open session

| ID | Requirement |
|----|-------------|
| REQ-45 | On the PC interface, the header shows, in this order: name, state, label, Git, Subagents, search, "Interrupt", "⋯". |
| REQ-46 | On the phone interface, the header shows, in this order: back, state dot, name, context percentage, "⋯". |
| REQ-47 | "Interrupt" shows on a hosted session in every state except ended, as today. |
| REQ-48 | The "⋯" menu has "Rename session" for every session, on both interfaces. |
| REQ-49 | The "⋯" menu has "Terminate session" only on a hosted session that has not ended, and it asks for a confirmation only when Claude is working, as today. |
| REQ-50 | On the phone interface, the "⋯" menu also shows the label, the folder path, "Git changes", the text size, the tokens and the cost. |
| REQ-51 | After "Terminate session", the session stays open as an ended session, as today, on both interfaces. |
| REQ-52 | An open ended session has a "Resume session" button when its card offers "Resume" today, and the button does the same as that action. |
| REQ-53 | On the PC interface, the footer shows the path, the context, the tokens, the cost and the text size. |
| REQ-54 | An external session keeps its read-only conversation, its "open in another terminal" text and "Resume here", on both interfaces. |
| REQ-55 | The terminal search keeps the next, previous and count controls, on both interfaces. |
| REQ-56 | The text size keeps its range of 8-32px, and its default is 13px. |
| REQ-98 | On the phone interface, the "⋯" menu of a hosted session has "Search", which opens the search box with the focus in its field, as the button does today. |
| REQ-99 | On the phone interface, the "⋯" menu has "Interrupt" in the states of REQ-47, and it interrupts Claude as the button does today. |

## Feature: Git and Subagents

| ID | Requirement |
|----|-------------|
| REQ-57 | On the PC interface, Git and Subagents open in a panel beside the terminal and do not cover it. |
| REQ-58 | Only one of the two is open at a time, as today. |
| REQ-59 | On the phone interface, each of the two opens as a sheet. |
| REQ-60 | Git is offered only for a folder with a repository, as today, also when Git reports an error there. |
| REQ-61 | The Git view keeps the history graph, the staged files apart from the unstaged ones, several repositories with their filter, the diffs and refresh. |
| REQ-62 | The Subagents button shows for every session, as today, in the new look and with no number. |
| REQ-63 | On the phone interface, the Subagents button is only an entry of the "⋯" menu, for every session, which reads "Subagents" and opens the list, with no number. |
| REQ-64 | When the last subagent ends, an open Subagents view stays open, as today. |
| REQ-65 | A click on a subagent opens its conversation, on both interfaces. |

## Feature: Writing from the phone

| ID | Requirement |
|----|-------------|
| REQ-66 | On the phone interface, an open hosted session has a key row with Esc, Tab, Enter, the four arrows and Ctrl+C. |
| REQ-67 | While a permission request is open, the row starts with one numbered key for each option of the request on the screen (1 to 3, or 1 to 4), and they go when the request is no longer open. |
| REQ-68 | Each numbered key sends its number to the session, only while that option is on the screen. |
| REQ-69 | Under the keys, a "Message Claude" field with a send button sends its text to the session as one message, slash commands included. |
| REQ-70 | An empty message sends nothing. |
| REQ-71 | While a request is open, a message from the field never answers it: nothing goes to the session, the text stays in the field, and the client says why. Once the request has an answer, given in any way and on any device, the field sends again. |
| REQ-72 | After the key 3 has refused a permission, the next message from the field reaches Claude. |
| REQ-73 | A message that could not be sent stays in the field. |
| REQ-74 | A rotation of the phone in a browser page, or a return to the list, does not lose the text in the field, and the text never goes to another session. |
| REQ-75 | On the phone interface, while a request or a panel is open, a tap on the terminal lets the user type in the terminal. |
| REQ-76 | The key row and the field do not show on the PC interface, nor on an ended or external session. |
| REQ-100 | On the phone interface, with no open request and no open panel, a tap on the terminal of a session that has the field starts the writing in the field, and no typed text goes to the terminal. |
| REQ-101 | When the open request or panel closes, typed text goes to the field again, with no action of the user. |
| REQ-102 | A request or a panel that opens while the user writes in the field does not move the writing to the terminal. |
| REQ-103 | The key row acts on the terminal whatever text is in the field, and leaves that text as it is. |
| REQ-104 | The key row also has "Send now", after "Enter", which makes Claude Code send its queued messages at once. |

## Feature: New session and Resume windows

| ID | Requirement |
|----|-------------|
| REQ-77 | The New session window keeps today's content, fields and steps, in the new look. |
| REQ-78 | The New session window keeps the choice of any folder, by path or from the folder list. |
| REQ-79 | The Resume window keeps today's content and steps, in the new look. |
| REQ-80 | The Resume window keeps the search, the favourites filter, the star on each row and the warning for a session that runs in another terminal. |
| REQ-81 | In the Resume window, the project path of the rows on screen stays visible during the scroll. |

## Feature: Settings

| ID | Requirement |
|----|-------------|
| REQ-82 | Settings shows the sections that it shows today, in today's order, with Updates last. |
| REQ-83 | Each section keeps every field and rule of today. |
| REQ-85 | On the phone interface, Settings shows the same sections and fields as today. |
| REQ-86 | In a remote client, "Log Out" is in Appearance on the phone interface, and stays in the navigation column on the PC interface. |

## Feature: Quality on every screen

| ID | Requirement |
|----|-------------|
| REQ-87 | Text meets WCAG 2.2 AA contrast in the three themes, and a colour of the mock that fails changes only as much as needed. |
| REQ-88 | Every action works with the keyboard and shows a visible focus, except drag and drop. |
| REQ-89 | On the phone interface, the touch area of every button is at least 44px high. |
| REQ-90 | On the phone interface, the page needs no zoom and no sideways scroll. |
| REQ-91 | On the phone interface, the bottom bar, the Android bars and the on-screen keyboard hide no content that the user cannot scroll into view. |
| REQ-92 | After each change of layout, the terminal fills its space again and Claude Code receives the new size. |
| REQ-93 | The effects of `ui_transitions.md` still play, and are off when the system asks for reduced motion. |

## What today's specs say

| Point | Today |
|-------|-------|
| "Interrupt" | It shows in every state except ended. The mock shows it only while Claude runs. |
| "Terminate" | The confirmation opens only for a session that is working. In every other state the session stops at once. The session then stays open as ended, also on the phone. |
| Phone rule | One query, at most 600px wide and touch as main pointer. The installed app keeps its touch behaviour in landscape too. |
| Typing on the phone | A tap on the terminal opens the keyboard. The key row has Esc, the arrows and Ctrl+C, with no Tab and no Enter. |
| Refused permission | The state rules list no event for a permission refused with the key 3. By these rules the session stays in "Needs input", so state alone cannot satisfy REQ-67, REQ-71 and REQ-72. |
| Request on a card | "Permission for <tool>" and the time, or the label when the tool is not known. The command does not show. |
| Stars and pencil on the PC | An unmarked star and the pencil show on hover or keyboard focus. On the phone the buttons that need a hover always show. |
| Subagents button | It shows for every session, with no number. |
| Shortcuts on the open session | Rename, resume and dismiss run inside the card. A filter that hides the card would turn them off, so REQ-35 needs work. |
| Reload | It shows in the installed app only: in the top bar, and in the header of an open session on the phone interface. |
| "N need input" pill | It shows the count and has no action. |

Before the fix, with the seven batches done:

| Point | Today |
|-------|-------|
| Status bar | The manifest gives one fixed colour, the page background of Dark Blue, in every theme. |
| Zoom | A double tap does not zoom. Two fingers do, also on the terminal. |
| Focus after an action | "Interrupt" and the close of the search box give the focus to the terminal. |
| Open request | The server sends it to the page with the session. |
| Open panel | Only the server knows it, and it says so only when it refuses a message. REQ-75 and REQ-101 need it in the page. |

## Assumptions

Human decisions of 2026-12-26:

- **Behaviour.** If the mock changes the behaviour of a function that the app has, the change is ignored. It is there only because the mock was drawn from screenshots.
- **Scope.** Only two groups of functions are new: writing from the phone (the "Message Claude" field and the keys 1, 2, 3, Tab and Enter), and the filters (sessions, and "Favorites" on projects). Everything else is graphics only.
- **Added after the trial of the fix on the phone.** "Subagents" goes into the "⋯" menu (REQ-63), and the key row gets "Send now" (REQ-104), a new function.

Gatekeeper decisions of 2026-12-26:

- **No number of running subagents (REQ-62, REQ-63).** The mock shows one, but it is not in the two groups of new functions.
- **Windows 11 look (REQ-3).** It takes the colours of the mock, and keeps its own font, corners and window buttons.
- **End of an open request (REQ-71).** The keys 1, 2, 3, Enter, Esc, typing in the terminal and an answer on the PC all end it. A session that only waits for the next message has no open request, also when it shows "Needs input". Reason: a hold that never ends makes the field useless.

Planner defaults:

- **Reload inside an open session.** Replaced by the fix: it was in the phone header, and it is now in the "⋯" menu (REQ-16).
- **Click outside.** It closes a "⋯" menu. It does not close a window or the plan usage view, as today.
- **Rename from the "⋯" menu (REQ-48).** On the PC interface it opens the name editor in the card, as the shortcut does today. When the card is not on screen, for example on the phone, a small window holds the same field with the same rules. Reason: without the card there is no other place for the field.
- **"N need input" pill at the head of the list.** It goes. Reason: it has no action, and the count of the "Needs input" filter gives the same number.
- **"Resume session" (REQ-52).** An external session has "Resume here" already, so it gets no second button.
- **Questions of Claude (REQ-67, REQ-71).** The keys 1, 2 and 3 show for a permission only. The field holds its text during a question too, because Enter would choose an answer.
- **Search and text size.** They stay on hosted sessions only, as today.
- **Touch areas (REQ-89).** Where the mock draws a lower button, such as the filters at 36px, the drawing stays and the touch area grows to 44px.

Planner defaults for the fix:

- **Focus after "Interrupt" and after the search (REQ-98, REQ-99).** On the phone interface it no longer goes to the terminal. Reason: REQ-100.
- **Status bar under a window (REQ-94).** It keeps the colour of the theme while the dark layer is over the page.
- **Login page (REQ-94).** The rule holds there too, with the colour of that page.
- **Zoom on a PC (REQ-97).** The trackpad zoom and Ctrl with + or - of a PC browser stay as they are (gatekeeper).
- **Rotation (REQ-96).** Android treats the lock as a preference. If the system still turns the app, it shows the PC interface, as today.
- **External session (REQ-46).** On the phone interface, "Read-only" stays in its header and "Resume here" at the bottom, as today. Of the entries of the fix, its "⋯" menu gets only reload and "Subagents", because it has no search and no "Interrupt" today.
- **Tap (REQ-100).** A swipe that scrolls the terminal is not a tap, so it opens no keyboard, as today.

## Constraints on the whole plan

These are not REQs. They apply to every REQ above.

- A function that Vexel has today and the mock does not show stays, in the new style.
- The values saved by the user stay: list width, text size, theme and look. New defaults apply only without a saved value.
- The keyboard shortcuts keep their keys. The session filter is not saved.
- The server changes only for the writing from the phone and, with the fix, for the installation information and the login page.
- The fix does not change the PC interface on a PC.
- The interface works in the browser and in the desktop app, on macOS, Ubuntu and WSL.
- Every new text is in English.
- The final check on the phone needs the human's real device.
- Out of scope: what the spec lists under "Out of scope".
