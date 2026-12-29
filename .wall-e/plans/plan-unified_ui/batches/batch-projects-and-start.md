---
batch: projects-and-start
feature: Projects, New session and Resume
closed_req: [REQ-6, REQ-18, REQ-19, REQ-37, REQ-38, REQ-39, REQ-40, REQ-41, REQ-42, REQ-43, REQ-44, REQ-77, REQ-78, REQ-79, REQ-80, REQ-81, REQ-87, REQ-88, REQ-89, REQ-90, REQ-91, REQ-92, REQ-93]
depends: [open-session, session-list]
---

# Batch — Projects, New session and Resume

Requirements → `.wall-e/plans/plan-unified_ui/requirements.md`. The "Favorites" filter is new. The rest changes its look and its place only. This is the last batch, so it also closes the REQs that hold on every screen, with one check over the whole client.

**The mock gives look and layout only.** The steps and the content of the two windows stay as the module specs say. Never infer them from the script of the mock.

## Mock to open

File: `.wall-e/mockups/unified_ui/mock.html`. The table "What in the mock does not hold" of `.wall-e/analysis/unified_ui.md` outranks it.

| For | Selectors and functions | Pictures |
|-----|-------------------------|----------|
| Project list | `.pl`, `.pr`, `.av`, `.find`, `.chip`; the `projects` branch of `rows` and `list`, `A.pf` | `desktop-projects.png` |
| Project menu | `.ov.pop`, `.li`, `.li.bad`; markup in `V.project` | `desktop-projects.png` |
| Look of New session | `.sheet`, `.rr`, `.ck`, `.field`, `.sf`; markup in `V.new` | `desktop-resume.png` for the frame |
| Look of Resume | `.gh`, `.rr`, `.ck`, `.find`; markup in `V.resume` | `desktop-resume.png` |

In the mock a project starts a session at once, the row has no clickable star, and New session has a name field. None of these holds.

## What this batch builds

- **Project filter** → "All" and "Favorites" above the project rows.
- **Project menu** → the content of the "⋯" menu of a project, in the shared menu of batch open-session.

## Decisions

- **Avatar.** It takes the coloured look of `.av`. The colour comes from the folder path, so a project has the same colour everywhere.
- **Filter.** It lives in the page. The search is empty each time "Projects" opens, as today.
- **Star.** It shows by today's rule: a marked star always, an unmarked one on hover or keyboard focus, and always on the phone.
- **Missing folder.** The row and "New session" in its menu are disabled. The star, "Resume a session" and the remove action work.
- **Remove.** It acts at once, as today. An error shows under the row, and the focus goes to the next row.
- **"Resume a session".** It opens the Resume window as the navigation does: empty search, filter off, no session selected.
- **New session window.** Today's path field, "Recent", "Folders", focus and buttons, with the rows, fields and frame of the mock. It has no name field.
- **Resume window.** Today's search, filter, rows, pill, focus and buttons. The heading of each group has the look of `.gh`, with the folder path, and stays visible during the scroll.

## Interventions

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-1 | modify | `src/web/sessions/Avatar.tsx` | Coloured look of the mock, with a colour from the folder path, readable in the three themes. | REQ-6, REQ-39 | — |
| INT-2 | modify | `src/web/folders/ProjectList.tsx`, `src/web/folders/ProjectFavoriteButton.tsx` | Rows of the mock with avatar, name, star, time, path and "⋯". "Folder not found" stays. | REQ-38, REQ-39, REQ-41, REQ-44 | INT-1 |
| INT-3 | create | web, folders area | Filter "All" and "Favorites", together with the search, with a message when nothing matches. | REQ-37 | INT-2 |
| INT-4 | create | web, folders area | Project menu with its four entries, on the shared menu. Each runs the existing action. | REQ-18, REQ-19, REQ-40, REQ-42, REQ-44 | INT-2 |
| INT-5 | modify | `src/web/folders/ProjectRemoveButton.tsx` | Move the remove action, its error and its focus rule from the row to the menu. | REQ-41 | INT-4 |
| INT-6 | modify | `src/web/folders/SessionNameDialog.tsx` | New look. It opens from the row and from the menu. | REQ-42 | INT-4 |
| INT-7 | modify | `src/web/folders/FolderChooser.tsx` | New look of the New session window, with the same content and steps. | REQ-18, REQ-19, REQ-77, REQ-78 | INT-1 |
| INT-8 | modify | `src/web/history/ResumeDialog.tsx`, `src/web/history/RunningElsewhereWarning.tsx` | New look of the Resume window, with the same content and steps. | REQ-18, REQ-19, REQ-79, REQ-80, REQ-81 | INT-1 |
| INT-9 | modify | `src/web/AppLayout.tsx` | Open the Resume window and the name prompt from the project menu. | REQ-42, REQ-43 | INT-4 |
| INT-10 | create | e2e checks | One check over every screen and window, in the three themes and on both interfaces. Include a rotation, a panel, the keyboard and reduced motion. | REQ-87, REQ-88, REQ-89, REQ-90, REQ-91, REQ-92, REQ-93 | INT-2 to INT-9 |
| INT-11 | modify | `src/web/styles.css`, `src/web/phone-layout.css`, and the styles that INT-10 finds at fault | Repair what the check finds. Remove the shared styles that no screen uses any more. | REQ-6, REQ-87, REQ-88, REQ-89, REQ-90, REQ-91, REQ-92, REQ-93 | INT-10 |

## What must stay

- Search of projects by folder path, favourites first, live changes from another device, loading, empty and error states.
- New session: typed paths, parent folder, Enter on the path field, its error messages.
- Resume: search by label and folder, the star with its error, "Running in a terminal", the warning before a resume, the empty messages, no resume with Enter in the search.
- Focus back to the row or the button when a window or a menu closes.
- The cascade of the project rows.

## Tests that change by design

- Look of the project rows, remove action reached through the menu (e.g. `project-list`, `project-row`, `remove-project`, `favorite-project`).
- Coloured avatar in place of the neutral one (e.g. `project-row`, `dialogs`).
- Look and size of the New session and Resume windows, and look of the Resume headings (e.g. `dialogs`, `board-dialogs`, `popup-size`, `project-path`).

The name prompt after a click on a project, the results of each search and the steps of both windows must pass unchanged (e.g. `project-session-start`, `project-search`, `history-search`, `favorites-filter`, `resume-session`, `hosted-session`).

## Closing check

The tester checks REQ-87 to REQ-93 on every screen of the plan. The earlier batches checked their own screens, so a fault here is usually a side effect of a later batch. The complete browser e2e suite runs at the end. The Electron group is left to the human. The final check on the phone needs the human's real phone.

## Human acceptance

### Scenario: the user starts a session from a project

- REQ → REQ-39, REQ-42
- Given → the Projects list is open on the PC
- When → the user clicks a project, writes a name and confirms
- Then → a session with that name starts in the folder of the project and opens

### Scenario: the user finds a favourite project

- REQ → REQ-37, REQ-38
- Given → two projects are favourites, and they are at the top of the list
- When → the user chooses "Favorites" and types a part of one path
- Then → only that project shows

### Scenario: the user opens Resume from a project

- REQ → REQ-18, REQ-40, REQ-43
- Given → the "⋯" menu of a project is open near its button
- When → the user chooses "Resume a session"
- Then → the Resume window opens centred, with an empty search and every past session

### Scenario: the user removes a project

- REQ → REQ-41
- Given → a project is in the list, with no remove button on its row
- When → the user chooses "Remove from the list" in its "⋯" menu
- Then → the project leaves the list

### Scenario: the folder of a project is gone

- REQ → REQ-44
- Given → the folder of a project was deleted
- When → the user looks at its row and clicks it
- Then → the row says that the folder is not found, and no session starts

### Scenario: the user starts a session in any folder

- REQ → REQ-77, REQ-78
- Given → the New session window shows the path field, the recent projects and the folders
- When → the user chooses a folder and starts
- Then → a session runs in that folder

### Scenario: the user resumes a past session

- REQ → REQ-79, REQ-80, REQ-81
- Given → the Resume window shows many sessions of several projects
- When → the user scrolls, selects a session and presses "Resume"
- Then → the path of its project stayed visible during the scroll, and the session opens

### Scenario: everything works on the phone in portrait

- REQ → REQ-6, REQ-19, REQ-87, REQ-89, REQ-90, REQ-91
- Given → the phone is in portrait, in each of the three themes
- When → the user goes through the lists, a session, its menu, New session, Resume and Settings
- Then → every window and menu is a sheet from the bottom, and every text is readable
- And → no button is hard to tap, no page scrolls sideways, and nothing stays hidden behind a bar or the keyboard

### Scenario: the user works with the keyboard only

- REQ → REQ-88
- Given → Vexel is open on the PC
- When → the user goes with Tab and Enter from the list to a session, its menu and Settings
- Then → each step works, and the focus is always visible

### Scenario: the layout changes around the terminal

- REQ → REQ-92, REQ-93
- Given → a hosted session is open, and the system does not ask for reduced motion
- When → the user opens the Git panel and closes it
- Then → the panel slides, and the terminal fills its space with no cut line
- And → with reduced motion on, the panel appears at once
