---
request_slug: unified_ui
date: 2026-12-26
type: fix
size: broad
reference: .wall-e/analysis/ui_restyle.md
---

# Analysis — One interface for desktop and phone

## Request

> sviluppa questo mock! mi raccomando passa il mock ai vari agent

"Questo mock" is `.wall-e/mockups/unified_ui/mock.html`. Its script holds the behaviour, so read the whole file. Every later phase must open the mock and pass its path on.

Pictures in the same folder:
- `desktop-and-phone.png` → the session list and an open session, on both.
- `desktop-git.png` → the Git panel beside the terminal.
- `desktop-projects.png` → the project list and the menu of a project.
- `desktop-resume.png` → the Resume window.
- `desktop-light-menu.png` → the Light theme and the "⋯" menu of a session.
- `phone.png` → six phone screens.

Fix requested on 2026-12-26, after use of the installed application on an Android phone. The text was dictated: "Pixel" means Vexel, and "set di dati" means SDD.

> Usa il set di dati in modalità bug fix per apportare le seguenti modifiche: - Se possibile, vorrei che la parte di schermo che contiene ora, notifiche, batteria e via dicendo prenda il colore della schermata di Pixel. Attualmente se Pixel è bianca quella parte a me rimane nera. Non so se si può fare nell'applicazione installate da Google, ma valuta se è possibile farlo. - Nella schermata di home, la barra sotto la voglio in stile Android, quindi non una barra flottante, ma una barra che va a congiungersi alla parte bassa dello schermo dove c'è il pill per chiudere le applicazioni. Le barre classiche di Android, praticamente. Questa è più stile iOS, però la voglio di Android, quindi larga al 100% senza quello stile flottante. Fai in modo che io non possa ruotare il monitor e che l'applicazione non risponda alla rotazione e che non risponda neanche alla gesture di zoom, perché attualmente posso di fatto usare lo zoom nell'applicazione e viene fuori uno schifo. All'interno della sessione, i tastini per ricerca, stop e ricarica li metterei nel menù, quindi nel menù in sostanza, perché occupano troppo spazio.

> Nelle chat in alcune sessioni mi hai aggiunto un input text per scriverci dentro un messaggio a Claude. È un po' ridondante perché se io attualmente non ci clicco dentro, il messaggio viene scritto direttamente all'interno del terminale. Quindi cerca di migliorare almeno una cosa perché ad oggi non ha senso quell'input text messo così, perché appunto ci devo cliccare dentro io e non ha più senso. Se mi dimentico il testo va direttamente nel terminale e l'input è completamente bypassato.

Added later to the same fix. "Esce" means "Esc".

> Riprendi con il Plan ed aggiungi anche anche il tasto dei subagents deve finire all'interno del menu che compare cliccando i tre pallini! Inoltre nella barra dei tasti speciali "esce, Tab puoi metterci la combinazione ctrl+X+s? Serve per prioritizzare un messaggio in claude

## Reference

[ui_restyle.md](ui_restyle.md) → the last general restyle of the client. Other analyses hold the behaviour that this request keeps or changes. They are cited where they apply.

Changes:
- Desktop and phone share one style and one structure. The phone layout covers every screen, not only the main flow of [remote_access.md](remote_access.md) (lines 95-100, 121). The layout on the PC changes too.
- New: the "Message Claude" field and the keys 1, 2, 3, Tab and Enter on the phone, the session filters, the "Favorites" filter on projects.
- Moved: "Terminate" and the project actions go into "⋯" menus.

Changes of the fix, on the phone only:
- The Android status bar takes the colour of Vexel.
- The bottom bar is attached to the screen edges, and no longer floats.
- The installed application stays in portrait, and the zoom gesture has no effect.
- Search, "Interrupt" and reload move from the header of an open session to its "⋯" menu.
- "Subagents" moves from the strip above the keys to the same menu, and the strip goes.
- Typed text goes to the "Message Claude" field, also after a tap on the terminal.
- New: the key "Send now" in the key row.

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
- **Phone in landscape** → the PC interface, as today. The fix replaces this choice for the installed application, which no longer rotates.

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
| Number of running subagents on the button | "Subagents" with no number, as today |
| Strip of the subagents above the keys on the phone | A "Subagents" entry in the phone's "⋯" menu, with no number |
| Number of changed files in the phone's "⋯" menu | The "Git changes" entry only |
| Sections and fields of Settings | Today's, except the place of "Log out" on the phone |
| When the reload action shows | Where it shows today, except in an open session on the phone: there it is in the "⋯" menu |
| Floating bottom bar on the phone | A bar attached to the sides and the bottom of the screen |
| Search and "Interrupt" in the phone header | Entries of the phone's "⋯" menu |
| No pencil on the cards | The pencil stays |
| No clickable star on the project row | The star stays clickable |
| No "Enter" and "Send now" keys on the phone | Both are in the key row |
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
- The bottom bar must take the full width and reach the bottom edge of the screen, behind the Android gesture pill, with no space around it.
- In the installed application, the Android status bar must have the colour of the top of the Vexel screen, in each theme, with a readable clock and icons.
- After a change of theme, the status bar must take the new colour, at the latest when the application opens again.
- The list and the open session must be two separate views. A tap on a session must open it, and a back button must return to the list.
- The bottom bar must not show inside an open session.
- Every window and menu must rise from the bottom as a sheet.
- The reload action must show where it shows today, with the look of the mock. In an open session it must be only in the "⋯" menu.
- The application installed on the phone must stay in portrait when the phone rotates.
- In a browser page in landscape, the phone must show the PC interface, as today.
- The zoom gesture must not enlarge the page on the phone, in the installed application and in the browser.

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
- The phone header must show: back, state dot, name, context percentage, "⋯". The dot must keep showing when Claude works.
- On the phone, search, "Interrupt" and reload must be entries of the "⋯" menu, and each must do what its button does today.
- "Interrupt" must be available in the same states as today.
- The "⋯" menu must offer "Rename session", and "Terminate session" on a hosted session that has not ended.
- "Terminate session" must follow today's confirmation rule, and must have today's result, on the desktop and on the phone.
- On the phone, the "⋯" menu must also show the label, the folder path, "Git changes", "Subagents", the text size, the tokens and the cost.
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
- On the desktop, the Subagents button must show as today, in the new look, with no number.
- On the phone, "Subagents" must be only an entry of the "⋯" menu, with no number, for every session that has the button today. It must open the same sheet, and no strip must show above the keys.
- A click on a subagent must open its conversation, as today.

Writing from the phone, in portrait
- An open hosted session must show a key row with Esc, Tab, Enter, "Send now", the four arrows and Ctrl+C.
- "Send now" must make Claude Code send the queued messages at once, without waiting for the end of its work. Text still in the field is not sent.
- While Claude asks for a permission, the row must start with the keys 1, 2 and 3. Each must send its number to the session.
- Under the keys, a "Message Claude" field with a send button must send its text to the session as a message, slash commands included.
- An empty message must send nothing.
- A message from the field must never choose a permission answer by accident, for example a text that starts with "1".
- After the key 3, the user must be able to write from the same field what Claude must do instead.
- A message that could not be sent must stay in the field.
- A tap on the terminal must start the writing in the field, so typed text never goes to the terminal by mistake.
- Only while a request or a panel of Claude is open and the field cannot send, a tap on the terminal must let the user type in the terminal. Free answers and searches in panels need this.
- When that request or panel closes, typed text must go to the field again.
- A request that arrives while the user writes in the field must not move the writing to the terminal.
- The key row must keep acting on the terminal, whatever text is in the field.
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
- Fix: the field is the one place to write on the phone interface. This replaces "typing directly in the terminal stays possible".
- Fix: the rotation is refused only in the installed application, because a browser page cannot always refuse it.
- Fix: search, "Interrupt", reload and "Subagents" move on the phone only. The PC header does not change.
- Fix: the key for Ctrl+X Ctrl+S reads "Send now" and stands after "Enter", because the name says what it does.
- Fix: the text size of the terminal stays adjustable from the "⋯" menu, so the zoom gesture is not needed.

Analyst defaults:
- A request that arrives during the writing does not move it, because the rest of the text could answer the request by accident.
- The session filter is not saved. It is "All" after a reload.
- Reordering by drag and drop is available only with the filter "All", because a filtered list hides some positions.

## Constraints

What Android allows, for the fix:
- **Status bar** → possible: an installed application can set its colour, and a page can replace the default colour ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/How_to/Customize_your_app_colors)). No source found confirms that Chrome applies a new colour while the application is open.
- **Rotation** → possible in the installed application, but the system treats it as a preference. A browser page may not be able to do it ([MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Manifest/Reference/orientation)).
- **Zoom** → possible: Chrome on Android lets a page turn the gesture off, unless the user turned on "Force enable zoom" in the accessibility settings of Chrome ([QuirksMode, 2020](https://www.quirksmode.org/blog/archives/2020/12/userscalableno.html)).

What Claude Code does on "Send now" (Ctrl+X Ctrl+S, [key bindings](https://code.claude.com/docs/en/keybindings.md)):
- Work that can go to the background continues there, and Claude reads the messages at once. A response in progress is interrupted ([interactive mode](https://code.claude.com/docs/en/interactive-mode.md)).

## Risks

- The change touches every screen at once. A function that the mock does not show can get lost.
- Many tests check today's layout, sizes and texts, and will need updates.
- The Git panel is narrow beside the terminal. The history graph and the diffs can be hard to read there.
- With the list and a side panel open, a small window leaves few columns to the terminal.
- Glass surfaces can make text hard to read over the terminal, mostly on the full-width sheets of the phone.
- An application already installed can keep the old rotation and colour for some time. Chrome updates it only when it is closed, with the phone charging and on Wi-Fi ([web.dev](https://web.dev/articles/manifest-updates)). A new installation can be necessary.
- "Interrupt" in the menu needs one more tap to stop Claude. Esc and Ctrl+C stay in the key row.
- "Send now" needs Claude Code 2.1.275 or later. An older version does not know it. Before 2.1.281, it always interrupts the work of Claude.
- "Send now" does not work if the user changed that shortcut in the key bindings of Claude Code.
- In the browser, a rotation of the phone changes the interface. Text in the message field can get lost at that moment.
- A permission request can have fewer or more than three answers, or arrive while the user writes a message.
- The final check on the phone needs the human's real device.

## Scope

In scope:
- The look and the layout of the mock on every screen, for the desktop and the phone in portrait, in the three themes.
- The new functions: message field, keys 1, 2, 3, Tab and Enter, session filters, "Favorites" filter on projects.
- The "⋯" menus, and the side panel for Git and Subagents.
- The fix on the phone: status bar colour, attached bottom bar, no rotation, no zoom gesture, shorter session header, "Subagents" in the "⋯" menu, one place to write, the "Send now" key.
- The update of the tests that these changes affect.

Out of scope:
- Everything listed in "What in the mock does not hold".
- A phone interface for landscape, and a layout of its own for tablets.
- A rotation lock in a browser page, and any change of the fix to the PC interface.
- Changes to the output of Claude Code in the terminal.
- New fonts, new themes, new settings and new shortcuts.
- Changes to remote access, login, notifications and the way usage is read.
- Answering a permission from the list or from a notification.
