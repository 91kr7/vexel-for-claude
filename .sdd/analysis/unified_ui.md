---
request_slug: unified_ui
date: 2026-12-26
type: evolution
size: broad
reference: .sdd/analysis/ui_restyle.md
---

# Analysis — One interface for desktop and phone

## Request

> sviluppa questo mock! mi raccomando passa il mock ai vari agent

"Questo mock" is `.sdd/mockups/unified_ui/mock.html`. Its script holds the behaviour, so read the whole file. Every later phase must open the mock and pass its path on.

Pictures in the same folder:
- `desktop-and-phone.png` → the session list and an open session, on both.
- `desktop-git.png` → the Git panel beside the terminal.
- `desktop-projects.png` → the project list and the menu of a project.
- `desktop-resume.png` → the Resume window.
- `desktop-light-menu.png` → the Light theme and the "⋯" menu of a session.
- `phone.png` → six phone screens.

## Reference

[ui_restyle.md](ui_restyle.md) → the last general restyle of the client. Other analyses hold the behaviour that this request keeps or changes. They are cited where they apply.

Changes:
- Desktop and phone share one style and one structure. The phone layout covers every screen, not only the main flow of [remote_access.md](remote_access.md) (lines 95-100, 121). The layout on the PC changes too.
- New: the "Message Claude" field and the keys 1, 2, 3, Tab and Enter on the phone, the session filters, the "Favorites" filter on projects.
- Moved: "Terminate" and the project actions go into "⋯" menus.

## Summary

Give Vexel the look and the layout of the mock, on the desktop and on the phone. Add the few new functions of the mock. Keep every other function and rule of today.

## Business goal

The user works with the same sessions from the PC and from the phone. With one structure, the user finds each function in the same way on both. On the phone, the user can answer Claude and give instructions without typing in the terminal.

## Human decisions

On 2026-12-26:
- **Behaviour** → if the mock changes the behaviour of a function that the app has, ignore the change. It is there only because the mock was drawn from screenshots. So the mock gives look and layout only. A new entry or button that runs an existing function exactly as today is layout. The only new functions are the ones listed as "New" in Reference.
- **Plan usage** → a button only, as today. No percentage in the top bar.
- **Windows and menus** → today's glass, on the shapes and positions of the mock.
- **Click on a project** → asks for the session name first, as today.
- **Phone in landscape** → the PC interface, as today.

## What in the mock does not hold

| In the mock | What to build |
|-------------|---------------|
| Plan percentage and bar in the top bar | A button in the same style, with no figure |
| Solid windows and menus | 60% opaque surface with an 8px blur ([popup_glass.md](popup_glass.md)) |
| Blurred page behind a window | A dark layer with no blur |
| A project starts a session at once | The name prompt comes first |
| "Press again to terminate", and the return to the list after it | Today's confirmation rule and today's result |
| Latest text of Claude on idle cards | The content that each card shows today |
| Steps and content of the New session and Resume windows | Today's steps and content, in the new look |
| When the Git and Subagents buttons and panels show, close or exclude each other | Today's rules |
| Number of running subagents on the button and on the phone's strip | "Subagents" with no number, as today |
| Number of changed files in the phone's "⋯" menu | The "Git changes" entry only |
| Sections and fields of Settings | Today's, except the place of "Log out" on the phone |
| When the reload action shows | Where it shows today |
| No pencil on the cards | The pencil stays |
| No clickable star on the project row | The star stays clickable |
| No "Enter" key on the phone | "Enter" is in the key row |
| Colours of the three window dots | Today's dots ([golden_gate_dots.md](golden_gate_dots.md)) |
| Text, coloured lines, prompt and clickable answers inside the terminal | The real output of Claude Code |
| Names, costs, percentages, times, shortcut keys | Real data |
| Bar "Desktop / Telefono / Insieme", device frames | Nothing: they belong to the presentation |

## Requirements

### Functional

Look, on every screen
- Each element shown in the mock must take its layout, size, spacing, radius, border, icon and text from the mock, except for the table above.
- The Light, Dark and Dark Blue themes must take the colours of the mock.
- The current fonts of Vexel must stay.
- The Windows 11 look must stay available, with the new layout and with its own font, corners and window buttons.
- Screens that the mock does not show, such as login, errors and empty states, must use the same style.

Structure on the desktop
- A navigation column on the left must hold "+", "Sessions", "Projects" and "Resume", with "Settings" at the bottom.
- "Sessions" must carry a badge with the number of sessions that need input, hidden at zero.
- The session list or the project list must stand beside the open session.
- A change between "Sessions" and "Projects" must change the list only. The open session must stay open.
- New session, Resume and Settings must open as centred windows.
- The plan usage, the "⋯" menu of a session and the "⋯" menu of a project must open as small menus near their button.
- The list must stay resizable, with 316px as the new default width.

Structure on the phone, in portrait
- The navigation must be a bar at the bottom with the same five entries and "+" in the middle.
- The list and the open session must be two separate views. A tap on a session must open it, and a back button must return to the list.
- The bottom bar must not show inside an open session.
- Every window and menu must rise from the bottom as a sheet.
- The reload action must show where it shows today, with the look of the mock.
- In landscape, the phone must show the PC interface, as today.

Session list
- The list must offer four filters: "All", "Needs input", "Running" and favourites (★). The first three must show their count.
- "Needs input" and "Running" must select sessions by state, hosted and external. An idle session is not "Running".
- A filter must keep the groups and their order.
- With no session to show, the list must say so.
- A filter must never close the open session.
- A new or resumed session must bring the filter back to "All".
- Each card must show the content it shows today in each state, in the layout of the mock. An idle card must show no latest text of Claude.
- A card that needs input must show the request detail of today, and "Reply" where it shows today.
- The cards must keep the pencil, "Dismiss" and "Resume" on ended sessions, the running tool, the no-activity signal, and drag and drop.

Project list
- The list must offer the filters "All" and "Favorites", which combine with the search.
- Favourite projects must stay at the top.
- Each row must have a "⋯" menu with "New session", "Resume a session", the favourite action and "Remove from the list".
- The remove action must be only in that menu. The star must also stay on the row.
- A click on the row, or "New session" in its menu, must ask for the session name before the start.
- "Resume a session" must open the Resume window as it opens today, with no search set.

Open session
- The desktop header must show, in this order: name, state, label, Git, Subagents, search, "Interrupt", "⋯".
- The phone header must show: back, state dot, name, context percentage, search, "Interrupt", "⋯".
- "Interrupt" must be available in the same states as today.
- The "⋯" menu must offer "Rename session", and "Terminate session" on a hosted session that has not ended.
- "Terminate session" must follow today's confirmation rule, and must have today's result, on the desktop and on the phone.
- On the phone, the "⋯" menu must also show the label, the folder path, "Git changes", the text size, the tokens and the cost.
- An open ended session must show a "Resume session" button when its card offers "Resume" today. The button must do the same as that action.
- The desktop footer must show the path, the context, the tokens, the cost and the text size.
- An external session must keep its read-only conversation, its "open in another terminal" text and "Resume here", on the desktop and on the phone.
- The terminal search must keep the next, previous and count controls.
- The text size must keep its range of 8-32px, with 13px as the new default.

Git and Subagents
- On the desktop, Git and Subagents must open in a panel beside the terminal, and must not cover it.
- On the phone, each must open as a sheet.
- Their buttons and panels must show, close and exclude each other by today's rules.
- The Git view must keep the history graph, staged apart from unstaged, several repositories with their filter, and refresh.
- The Subagents button must show as today, in the new look, with no number.
- On the phone, the Subagents button must be the strip above the keys. It must read "Subagents" and open the list, with no number.
- A click on a subagent must open its conversation, as today.

Writing from the phone, in portrait
- An open hosted session must show a key row with Esc, Tab, Enter, the four arrows and Ctrl+C.
- While Claude asks for a permission, the row must start with the keys 1, 2 and 3. Each must send its number to the session.
- Under the keys, a "Message Claude" field with a send button must send its text to the session as a message, slash commands included.
- An empty message must send nothing.
- A message from the field must never choose a permission answer by accident, for example a text that starts with "1".
- After the key 3, the user must be able to write from the same field what Claude must do instead.
- A message that could not be sent must stay in the field.
- Typing directly in the terminal must stay possible.
- The key row and the field must not show on the PC interface, nor on an ended or external session.

Other windows
- The top bar must have a plan usage button, and its view must keep the rules of [usage_limits.md](usage_limits.md).
- The New session window must keep today's content and steps, the choice of any folder included.
- The Resume window must keep today's content and steps: the search, the favourites filter, the star on each row, and the project path visible during the scroll.
- Settings must show the sections and fields it shows today, on the desktop and on the phone, with Updates last.
- "Log out" must be in Appearance on the phone interface only. On the PC interface it must stay in the navigation column.

### Non-functional

- Text must meet WCAG 2.2 AA contrast in the three themes. Where a colour of the mock fails, it must change only as much as needed.
- Every action must work with the keyboard and show a visible focus, except drag and drop.
- The buttons of the phone interface must be at least 44px high, as in the mock.
- In portrait, the phone must need no zoom and no sideways scroll of the page.
- On the phone, no content may stay hidden behind the bottom bar, the Android bars or the on-screen keyboard.
- The terminal must fill its space again after each change of layout, and Claude Code must receive the new size.
- The effects of [ui_transitions.md](ui_transitions.md) must keep working, and must be off when the system asks for reduced motion.
- The interface must work in the browser and in the desktop app, on macOS, Ubuntu and WSL.
- Every new text must be in English.

## Assumptions

Gatekeeper decisions:
- A function that Vexel has today and the mock does not show stays, in the new style.
- Values saved by the user stay: list width, text size, theme. The new defaults apply only without a saved value.
- The keyboard shortcuts work as today, whatever filter is on.
- The star stays on the project row, because the human asked for it in [ui_restyle.md](ui_restyle.md).
- The phone interface keeps today's condition: a width of at most 600px and touch as the main pointer. A narrow window on a PC keeps the PC interface.

Analyst defaults:
- The session filter is not saved. It is "All" after a reload.
- Reordering by drag and drop is available only with the filter "All", because a filtered list hides some positions.

## Risks

- The change touches every screen at once. A function that the mock does not show can get lost.
- Many tests check today's layout, sizes and texts, and will need updates.
- The Git panel is narrow beside the terminal. The history graph and the diffs can be hard to read there.
- With the list and a side panel open, a small window leaves few columns to the terminal.
- Glass surfaces can make text hard to read over the terminal, mostly on the full-width sheets of the phone.
- A rotation of the phone changes the interface. Text in the message field can get lost at that moment.
- A permission request can have fewer or more than three answers, or arrive while the user writes a message.
- The final check on the phone needs the human's real device.

## Scope

In scope:
- The look and the layout of the mock on every screen, for the desktop and the phone in portrait, in the three themes.
- The new functions: message field, keys 1, 2, 3, Tab and Enter, session filters, "Favorites" filter on projects.
- The "⋯" menus, and the side panel for Git and Subagents.
- The update of the tests that these changes affect.

Out of scope:
- Everything listed in "What in the mock does not hold".
- A phone interface for landscape, and a layout of its own for tablets.
- Changes to the output of Claude Code in the terminal.
- New fonts, new themes, new settings and new shortcuts.
- Changes to remote access, login, notifications and the way usage is read.
- Answering a permission from the list or from a notification.
