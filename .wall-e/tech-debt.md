# Technical debt

Known defects and shortcuts that were left open on purpose. One row per item. An item leaves the table when the fix that closes it is merged; its row then moves to "Closed" with the fix.

| Id | Date | What | Contract broken | Evidence | Proposed fix | Decided by |
|----|------|------|-----------------|----------|--------------|------------|
| TD-14 | 2026-12-26 | **Tests, superfluous.** 761 of about 5,400 tests prove nothing that another test does not prove already, or check only the look, internal details or removed features. 174 more tests mix useful and superfluous checks. They slow down the runs and fail at each change of the graphics. | None. `.wall-e/knowledge-base/entries/tests-worth-writing.md`: a superfluous test is removed. | Static reading of all the 458 test files on 2026-12-26; no test was run. The complete list is in "TD-14: tests to remove" at the end of this file. | Review the list, then remove the confirmed tests and run the complete suites. | The human, 2026-12-26: recorded here for a second analysis; nothing is removed before it. |
| TD-15 | 2026-12-29 | On the phone, after a turn from landscape to portrait the page sometimes keeps the PC interface. The cause is not known. | plan-joined_list/REQ-15 | `e2e/phone-screen.spec.ts:607`: alone it failed 4 times of 40 on the branch and 8 of 50 on `main` | Find out first if the page or only the test is wrong. The switch is in `src/web/phone-layout.ts` | The human, 2026-12-29, closing of plan-needs_input_signal |
| TD-16 | 2026-12-29 | When the session of a focused card changes group, for example because it starts to need input, the keyboard focus is lost. Each group has its own list, so the page builds the card again. | None | `src/web/sessions/SessionList.tsx`, the `<ul>` of each group | Give the focus back to the card after the move, or keep all the cards in one list | The human, 2026-12-29, closing of plan-needs_input_signal |
| TD-17 | 2026-12-29 | **Test, unstable.** The test on the search matches in the dark theme failed once in a complete run: no outline on the current match. It never failed again in 110 runs alone on the branch and 120 on `main`. | None proven | `e2e/terminal-search.spec.ts:441` | Wait for the outline in the test, or look for a late drawing in the page | The human, 2026-12-29, closing of plan-needs_input_signal |

## Closed

| Id | Date closed | Closed by |
|----|-------------|-----------|
| TD-1 | 2026-11-23 | Branch `fix/flaky-tests`: a call of `ProcessList.list()` during a read gets the rows of the next read, never of one that started before it. |
| TD-2 | 2026-11-23 | Branch `fix/flaky-tests`: `Session.resize` ignores the error of a pty that closed before the exit event. |
| TD-3 | 2026-11-23 | Branch `fix/flaky-tests`: the test waits up to 15 s for the terminal to attach, and the e2e limits are generous for a loaded machine. |

## TD-14: tests to remove

Candidates only: **no test has been removed or changed.** The list comes from a static reading of every test on 2026-12-26, with the rule `tests-worth-writing`.

**How to read the tables**
- `Line` is the line on 2026-12-26. Another session was changing some e2e files that day: when a line has moved, look for the title.
- `Kind`: DUPLICATE = another test proves the same fact; LOOK = colours, sizes, positions, icons, shape of an effect; IMPLEMENTATION = internal details; OBSOLETE = removed features or dead code; CANNOT-FAIL = it passes whatever the code does.
- `Why, and what still covers it`: `:123`, "same file" and "this file" are lines of the same test file. File names may be shortened.
- `Sure`: high = the same fact was seen in another test, or no function is involved; medium = the function stays covered, but by several tests together or with a small detail lost.

**Rule for the removal**: a covering test must stay. No candidate below relies on another candidate; when one is taken off the list or added, check the column again.

### Summary

| Area | Tests read | To remove | of which high | To trim |
|------|-----------|-----------|---------------|---------|
| Desktop | 539 | 52 | 30 | 12 |
| Git | 534 | 114 | 76 | 10 |
| Activity, subagents and external sessions | 651 | 82 | 40 | 17 |
| Remote access and server start | 759 | 72 | 23 | 20 |
| Sessions, server | 665 | 102 | 76 | 2 |
| Sessions, web | 610 | 68 | 39 | 28 |
| Projects, history and processes | 629 | 73 | 31 | 27 |
| Shell, settings, shortcuts | 754 | 131 | 90 | 32 |
| Look, layout and motion e2e | 272 | 67 | 46 | 26 |
| **Total** | **5,413** | **761** | **451** | **174** |

By kind: DUPLICATE 551, LOOK 100, IMPLEMENTATION 43, OBSOLETE 38, CANNOT-FAIL 29.

### Files that can go completely

- `src/desktop/named-session-texts.test.ts`
- `src/server/installed-version-route.test.ts`
- `src/server/sessions/plain-excerpt-max-length.test.ts`
- `src/web/dialogs/WarningDialog.test.tsx`
- `src/web/sessions/FavoriteIndicator.test.tsx` (with its component, see "Dead code")
- `e2e/dark-blue-theme.spec.ts`, `e2e/english-ui.spec.ts`, `e2e/motion-common-rules.spec.ts`, `e2e/top-bar.spec.ts`
- `e2e/desktop-git-explorer-window.spec.ts`, `e2e/desktop-turn-panel-window.spec.ts` (see "To decide")
- `e2e/studio-dark.spec.ts`, after its only useful test (:133, tooltip of "New Claude Code Session") moves to `e2e/page-frame.spec.ts`

Remove the deleted e2e files also from the lists in `playwright.config.ts`.

### To decide, one by one

- **Refusals of access.** They are duplicates, but they guard the security: `src/server/main.test.ts` :270, :279, :290, :294, :557, :1111; `src/server/main-local-access.test.ts` :353, :387; `src/server/main-installed-version.test.ts` :146; `src/server/remote/remote-listener.test.ts` :95, :101, :107. The last three test a "refuse everything" default that production never uses. `src/server/history/external-session-check.test.ts` :140 protects the key files; its covers :78 and :95 must stay.
- **Requirements of the desktop window.** The two desktop files above prove "works in the desktop window" (`plan-git_explorer/REQ-7`, `plan-git_graph/REQ-5`, `plan-session_activity/REQ-48`), but use no Electron function.
- **Linux tests.** Some candidates run on Linux only. `macos-keeps-linux-tests` protects them; `tests-worth-writing` says that it protects the functions, not the superfluous tests. The list follows the second.
- **Phone styles.** `src/web/phone-layout.test.tsx` :40 reads the style sheet, but is a cheap guard that the phone styles never reach the PC.
- **Android icon.** `e2e/android-install.spec.ts` :177 is worth keeping if the icon will be drawn again.
- **One assertion to move first.** `e2e/shortcuts-section.spec.ts` :358 is the only non-Mac proof that Ctrl+Shift+F does not reach the CLI: move that check to `e2e/navigation-shortcuts.spec.ts` :323.

### Dead code found with the tests

No application code uses these; only their tests do. Remove code and tests together.

- `FavoriteIndicator` (`src/web/sessions/FavoriteIndicator.tsx`)
- `orderSessions` (`src/web/sessions/session-order.ts:26`)
- `lastReadText` (`src/web/plan-usage/reset-time-format.ts:26`), also named in the specs of the module `app`
- `TurnModel.steps()` (`src/server/activity/turn-model.ts:271`). The step number stays, `startedBy.step` needs it. `src/server/activity/turn-model-workflow.test.ts:160` calls it too and must be adapted.

### Tests to correct, not to remove

- `src/server/processes/terminate-process-route.test.ts` :66 and :186: the titles say "after the answer", but nothing checks the order.
- `e2e/feedback-states.spec.ts` :746 and :759: the "light" and "dark" rounds change only the system colour scheme, which the application ignores. Both rounds test the Dark theme.
- `src/server/git/repository-detection.test.ts` :198 (a candidate): it does not test the case of its title, because `..` already sorts first. After its removal the case has no test, as today.

### Candidates

#### Desktop: 52 to remove

`e2e/desktop-git-explorer-window.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 115 | the "Git Explorer" button opens the panel with the repository and the branch, for hosted and external sessions | DUPLICATE | page and HTTP only, no Electron API; git-explorer.spec.ts:110, 212 | medium |
| 146 | the diff of a changed file in "Changes" and the graph with a merge in "History" show in the desktop window | DUPLICATE | same; git-explorer.spec.ts:274, 917 | medium |

`e2e/desktop-turn-panel-window.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 139 | opens beside a hosted session, and from the keyboard on an external session with the focus ring on each focused element | DUPLICATE | page only, no Electron API; e2e/turn-panel.spec.ts:250, 631, 751 | medium |

`e2e/desktop-window.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 270 | loading state: waiting text, rotating indicator, light colour scheme | LOOK | spinner and scheme are look, the text is repeated; startup-page.test.ts:18; desktop-window.spec.ts:352 | high |
| 436 | REQ-12, REQ-13, REQ-14: the tray icon shows "Vexel for Claude" and the menu "Open Window", "Quit" | DUPLICATE | tooltip and menu repeated; the rest is PNG size; desktop-tray.spec.ts:275 through `normalTray` (:248); the real tray host is still used at desktop-window.spec.ts:471, 507 | medium |
| 932 | REQ-32, REQ-33: in a narrow window, in both looks, the logo and the brand are a drag area and the window buttons are not | DUPLICATE | same CSS reading, both looks, five widths; windows-look.spec.ts:434; in Electron also desktop-window.spec.ts:1008 | high |
| 980 | REQ-40: the bar height and the place, size and look of the three buttons are the same on the startup page and on the client page | LOOK | geometry, colours, shadow, radius; no function; buttons act on both pages at :789, :821 | high |

`e2e/title-bar.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 81 | a click on "Plan Usage" opens and closes its popover, a double click toggles it twice | DUPLICATE | Playwright clicks are not affected by drag areas, so this is the plain popover test. Only the double click is not repeated elsewhere; plan-usage.spec.ts:121; no-drag at title-bar.spec.ts:70 | medium |
| 96 | at ${width} px the brand is still a drag area inside the window | DUPLICATE | same five widths and height, same default look, same point; windows-look.spec.ts:434 (the "vexel" loop) | high |

`e2e/window-buttons.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 368 | in the Windows 11 look a window blur leaves the caption buttons as they are | LOOK | compares colours before and after; no function involved | medium |
| 399 | in the browser the top bar has no window buttons | DUPLICATE | same check, both looks; windows-look.spec.ts:464 | high |

`src/desktop/attention-client.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 117 | opens a WebSocket to /api/attention of the origin at once | DUPLICATE | path and connection already proved; attention-client.test.ts:178 (path at line 190), :127; real backend at :314 | medium |

`src/desktop/attention-icon.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 19 | draws the badge in amber-500, with a dark and a light ring | LOOK | exact colours in an SVG; no function involved | high |

`src/desktop/mac-app-bundle.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 43 | name the bundle, the app, its bundle id and its icon file | DUPLICATE | only constants; mac-app-bundle.test.ts:148, 182, 188 use the literal values (macOS only) | medium |
| 61 | sizes the header and the entries by the content | DUPLICATE | `icnsEntries` already checks header length, entry lengths and data; mac-app-bundle.test.ts:53 | high |

`src/desktop/mac-app-menu.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 83 | splits the groups of the "Vexel for Claude" menu with single separators, one right before Quit | LOOK | separators; no function; items and order at :70 | high |
| 139 | runs no quit while the menu is built | DUPLICATE | :130 builds the menu and requires exactly one call after the click; mac-app-menu.test.ts:130 | high |

`src/desktop/menu-bar-icon.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 94 | %s is a %i px square PNG | LOOK | icon size; no function; files and @2x exist: tray-icon.test.ts:76 | high |
| 100 | %s is an SVG | LOOK | checks a source asset the app does not load; no function involved | high |
| 107 | %s draws with black pixels and transparency only | LOOK | pixel colour; macOS uses only the alpha of a template image; the "Template" file name is pinned by tray-icon.test.ts:66 | medium |
| 126 | $normal has transparent pixels cut out of the middle of the square | LOOK | shape of the letters; no function involved | high |
| 154 | $attention has a transparent gap where $normal is filled | LOOK | shape of the badge; "attention looks different" stays in the trimmed :136 | high |

`src/desktop/menu-entry.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 169 | on macOS uses AI_CLIENT_APPLICATIONS_DIR when set | DUPLICATE | the source returns the override before it reads the platform; menu-entry.test.ts:156; real macOS install at :221 | medium |
| 241 | the PNG is 256 × 256 with transparency | LOOK | asset dimensions; the only functional use (macOS icon file) is proved by mac-app-bundle.test.ts:69, on macOS only | medium |
| 250 | the SVG has the logo colours and draws the letters as paths, not text | LOOK | exact colours and SVG markup; no function; path and existence at menu-entry.test.ts:119 | high |

`src/desktop/named-session-texts.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 11 | titles the needs-input notification "<folder> · <name>" | DUPLICATE | same `notificationTexts` call with another label; the name is chosen on the server; notification-texts.test.ts:65; src/server/sessions/attention-monitor-names.test.ts:39 | high |
| 17 | shows "<folder> · <name>" as the tray entry of the waiting session | DUPLICATE | same `trayMenuTemplate` label; tray-icon.test.ts:86; attention-monitor-names.test.ts:39, 48, 61 | high |

`src/desktop/notification-center-server.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 90 | lists no capabilities, so the body is never escaped | DUPLICATE | the consequence is proved through SystemNotifications; notification-center-server.test.ts:310 | medium |
| 264 | imports no Electron value, only Electron types | IMPLEMENTATION | regex on the source text; no function involved | high |

`src/desktop/notification-rules.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 238 | shows the first event at once, alone | DUPLICATE | same input and result; notification-rules.test.ts:53 | high |
| 390 | starts no timer | IMPLEMENTATION | internal choice, nothing visible; burst timing at :245-:276 | medium |
| 441 | belongs to the session of the latest event | DUPLICATE | the `group()` helper already asserts `sessionId` and `replaces`; notification-rules.test.ts:245, 280, 290 | high |
| 453 | turns the group into the notification of the one session left when the latest session no longer needs input | DUPLICATE | same steps and same expected command; notification-rules.test.ts:366 (line 371) | medium |

`src/desktop/notification-texts.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 97 | counts every session it is given | DUPLICATE | same format with 3 instead of 2; notification-texts.test.ts:88 | medium |

`src/desktop/ntfy-publisher.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 181 | uses no Electron API | IMPLEMENTATION | regex on the source text; no function involved | high |

`src/desktop/remote-notification-text.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 19 | takes the last non-empty segment of a folder that ends with a slash | DUPLICATE | the title comes from the shared `notificationTitle`; notification-texts.test.ts:10; use of it at remote-notification-text.test.ts:14 | medium |
| 40 | shows the file path of an Edit | DUPLICATE | same branch, other strings; remote-notification-text.test.ts:34 | high |

`src/desktop/remote-rule.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 66 | waits 60,000 ms | DUPLICATE | only a constant; remote-rule.test.ts:71 (59,999, then +1), :261 | high |
| 245 | keeps at most one timer per session | IMPLEMENTATION | counts internal timers; the visible result (one send, count restarted) at remote-rule.test.ts:163 | medium |

`src/desktop/remote-settings-store.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 51 | has the defaults off, empty URL, empty token | DUPLICATE | only a constant; remote-settings-store.test.ts:60 | high |

`src/desktop/sound-rule.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 23 | plays for the first needs_input event | DUPLICATE | first assertion of other tests; sound-rule.test.ts:43, 51, 101 | medium |

`src/desktop/system-notifications.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 252 | never rejects when closing fails | DUPLICATE | :283 awaits the same failing close and would throw; system-notifications.test.ts:283 | high |
| 267 | writes one line naming the reason when the server fails a notification | DUPLICATE | subset of the consecutive case, same exact line; system-notifications.test.ts:292 | high |
| 275 | writes one line naming the reason when the connection fails | DUPLICATE | subset, same exact line; system-notifications.test.ts:302 | high |
| 422 | gives a new notification after the server closes the turn-end one | DUPLICATE | the close path does not read the kind; system-notifications.test.ts:215 | medium |
| 431 | reports the session of a clicked turn-end notification | DUPLICATE | the click path does not read the kind; system-notifications.test.ts:177 | medium |
| 463 | replaces in place, with the same id, the notification of the session of another kind | DUPLICATE | replacement and session-end urgency are each proved; system-notifications.test.ts:407, 445 | medium |

`src/desktop/tray-icon.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 16 | has the tooltip "Vexel for Claude" | DUPLICATE | only checks a constant; tray-icon.test.ts:40 | high |
| 20 | has two items, "Open Window" then "Quit" | DUPLICATE | `main.ts:97` always passes a list; same result as an empty list; tray-icon.test.ts:102 | high |
| 28 | "%s" runs only the %s action | DUPLICATE | same two click handlers; tray-icon.test.ts:129 | high |

`src/desktop/window-actions.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 141 | each maximize and unmaximize of the window sends the maximized state to the page | DUPLICATE | strict subset; window-actions.test.ts:218 | high |
| 203 | %s: close, minimize, maximize and restore act on the window and never hide or show it | DUPLICATE | in the source the platform changes only the resize listener; window-actions.test.ts:88, 97, 105, 113 | medium |

#### Git: 114 to remove

`e2e/git-explorer-transitions.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 165 | the panel slides in from the right and out to the right; the terminal keeps its text and sends one resize per slide | LOOK | slide direction is look; resize e2e/terminal-width.spec.ts:222; slide plays e2e/motion-common-rules.spec.ts:195. The check that the terminal text survives is lost | medium |
| 367 | the panel slides in from the right and out to the right beside the conversation | LOOK | open/close e2e/git-explorer.spec.ts:212; hidden while leaving :230 of this file | high |

`e2e/git-explorer.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 140 | a subfolder of a repository shows the repository root | DUPLICATE | src/server/git/repository-route.test.ts:49; e2e :274 opens from a subfolder | high |
| 164 | a detached HEAD shows "detached" and the short hash in the branch chip | DUPLICATE | src/server/git/repository-route.test.ts:55 + src/web/git/RepositoryList.test.tsx:145 | high |
| 176 | a git error appears as an alert in the panel | DUPLICATE | mocked response, no real integration; src/web/git/repository-lookup-store.test.tsx:117, src/web/git/GitExplorerButton.test.tsx:48, src/web/git/GitExplorerPanel.test.tsx:305 | medium |
| 243 | an external session outside any repository shows no "Git Explorer" button | DUPLICATE | src/web/git/GitExplorerButton.test.tsx:40; e2e :152 (hosted), :212 (external wiring) | medium |
| 307 | shows every line of an untracked file as added | DUPLICATE | src/server/git/diff-lookup.test.ts:72 + src/web/git/DiffView.test.tsx:26 | high |
| 317 | a clean repository says "No uncommitted changes" | DUPLICATE | e2e/git-explorer.spec.ts:455, src/web/git/ChangesTab.test.tsx:297 | high |
| 476 | a git error of the changes appears as an alert in the panel | DUPLICATE | mocked; e2e/git-explorer.spec.ts:613 (real corrupt index) | high |
| 555 | a repository with no commits says "No commits yet" and shows no error | DUPLICATE | e2e/git-explorer.spec.ts:1023 (superset) | high |
| 688 | a turn end of a session outside the repository does not refresh the panel | DUPLICATE | src/web/git/GitExplorerPanel.test.tsx:339, src/web/git/turn-end-watcher.test.tsx:41 | medium |
| 781 | an open commit closes after a refresh when it is no longer in the history | DUPLICATE | src/web/git/HistoryTab.test.tsx:294; refresh wiring e2e :728 | medium |
| 951 | labels the tip "detached" on a detached HEAD | DUPLICATE | src/web/git/HistoryTab.test.tsx:507 + src/server/git/repository-route.test.ts:55 | high |
| 962 | the merge commit lists its files against the first parent, shows the diff of one and the binary note of an image | DUPLICATE | src/server/git/commit-files-lookup.test.ts:109, src/server/git/history-route.test.ts:333, src/web/git/HistoryTab.test.tsx:167; wiring e2e :508, :566 | medium |
| 987 | a long history with no merges stays one straight line, and "Load more" joins the line with no gap | DUPLICATE | slow (150 commits); e2e/git-explorer.spec.ts:1458 (one lane, no gap, real browser), :566, src/web/git/HistoryTab.test.tsx:415 | medium |
| 1142 | a turn end of a session in a nested repository refreshes the list with no click | DUPLICATE | e2e :662 and :1131, src/web/git/GitExplorerPanel.test.tsx:489 | medium |
| 1157 | a damaged repository shows the git message on its entry and the others keep their branch | DUPLICATE | src/server/git/repository-detection.test.ts:253 + src/web/git/RepositoryList.test.tsx:86; damaged repository end to end e2e :1291 | medium |
| 1173 | a single repository shows its name and branch chip in the header, with no repository list | DUPLICATE | e2e/git-explorer.spec.ts:1619; tabs src/web/git/GitExplorerPanel.test.tsx:143 | high |
| 1182 | a folder with only plain subfolders and a repository at level 5 shows no "Git Explorer" button | DUPLICATE | src/server/git/repository-detection.test.ts:77, :228 + e2e :152 | high |
| 1307 | a single repository with changes shows "Staged" and "Unstaged" with no repository group | DUPLICATE | e2e :274 + src/web/git/GitExplorerPanel.test.tsx:470 | high |
| 1522 | a single repository shows the graph with no repository name on the rows | DUPLICATE | src/web/git/GitExplorerPanel.test.tsx:616 + e2e :917 | high |

`src/server/git/changes-lookup.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 25 | gives no entry for a clean repository | DUPLICATE | same real-git fact; src/server/git/changes-route.test.ts:68 | high |
| 31 | lists every change of the repository from a subfolder, with paths from the root | DUPLICATE | same three kinds from a subfolder; src/server/git/changes-route.test.ts:56 | medium |
| 95 | rejects with a GitError for a folder outside any repository | DUPLICATE | route also checks the message; src/server/git/changes-route.test.ts:92 | high |
| 102 | leaves the files, the index and HEAD unchanged | DUPLICATE | same snapshot; src/server/git/changes-route.test.ts:194 | high |
| 118 | gives the absolute root of the working tree from a subfolder | IMPLEMENTATION | internal helper; src/server/git/changes-route.test.ts:56, src/server/git/diff-lookup.test.ts:91 | high |

`src/server/git/changes-route.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 75 | reads the normalized path | CANNOT-FAIL | git accepts an un-normalized cwd, so it passes even without `resolve()`; no observable function; subfolder at :56 | medium |
| 102 | answers 500 git_error with the message of a git error | DUPLICATE | same `answer()` branch, with a fake runner; src/server/git/changes-route.test.ts:92 | high |
| 143 | answers binary: true for a binary file and cut: true for a diff over 5,000 lines | DUPLICATE | route passes the object through; src/server/git/diff-lookup.test.ts:129, :136 | medium |

`src/server/git/commit-files-lookup.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 114 | rejects with a GitError for an unknown hash | DUPLICATE | src/server/git/history-route.test.ts:168 | high |
| 121 | gives the diff of a file against the first parent | DUPLICATE | src/server/git/history-route.test.ts:179 (same assertions) | medium |

`src/server/git/diff-lookup.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 200 | leaves the files, the index and HEAD unchanged | DUPLICATE | src/server/git/changes-route.test.ts:194 (same three diffs) | high |

`src/server/git/diff-parser.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 62 | gives no line for a pure rename | DUPLICATE | same header-skip branch; src/server/git/diff-parser.test.ts:43, src/server/git/diff-lookup.test.ts:97 | medium |
| 102 | cuts a diff of 20,000 lines to its first 5,000 | DUPLICATE | src/server/git/diff-parser.test.ts:94, src/server/git/diff-lookup.test.ts:136 | high |

`src/server/git/git-runner.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 186 | rejects exit code 1 when no success codes are given | DUPLICATE | exit 3 and 2 with no codes are already rejected; src/server/git/git-runner.test.ts:130, :138 | medium |

`src/server/git/history-lookup.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 26 | has a page size of 100 | CANNOT-FAIL | src/server/git/history-lookup.test.ts:31 | high |
| 61 | gives an empty page, not an error, for a repository with no commits | DUPLICATE | src/server/git/history-route.test.ts:84 | high |
| 87 | rejects with a GitError outside any repository | DUPLICATE | src/server/git/history-route.test.ts:110 | high |
| 94 | runs only rev-parse and log | IMPLEMENTATION | pins which commands are used; the runner itself refuses writes; src/server/git/git-runner.test.ts:53, :75; src/server/git/history-route.test.ts:243 | high |

`src/server/git/history-route.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 120 | answers 500 git_error with the message of a git error | DUPLICATE | src/server/git/history-route.test.ts:110 | high |
| 322 | answers the files of the merge commit against its first parent | DUPLICATE | src/server/git/commit-files-lookup.test.ts:109, binary mark :85 | high |

`src/server/git/log-parser.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 58 | reads the committer date apart from the author date | DUPLICATE | :27 already uses two different dates; src/server/git/log-parser.test.ts:27 | high |
| 110 | reads a committer date that differs from the author date | DUPLICATE | src/server/git/history-route.test.ts:350 (real git) | high |
| 123 | reads both parents of a real merge commit | DUPLICATE | src/server/git/history-route.test.ts:314 (real git) | high |

`src/server/git/repository-detection.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 92 | finds a repository inside another one | DUPLICATE | src/server/git/repository-detection.test.ts:218, :170 | high |
| 156 | gives a detached HEAD as "detached" and the short hash | DUPLICATE | same `branchOf`; src/server/git/repository-route.test.ts:55 | medium |
| 198 | gives the repository around the folder first even when its path sorts after the others | DUPLICATE | misleading: ".." sorts before "aaa", so the title's case is never tested; src/server/git/repository-detection.test.ts:183 | high |
| 234 | gives none for a folder that does not exist | DUPLICATE | src/server/git/repository-route.test.ts:72 | high |
| 244 | gives none when git is not installed | DUPLICATE | src/server/git/repository-route.test.ts:78 | high |
| 307 | runs only rev-parse, symbolic-ref and ls-files | IMPLEMENTATION | src/server/git/git-runner.test.ts:53, :75; src/server/git/repository-route.test.ts:112 | medium |

`src/server/git/repository-lookup.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 26 | gives the root and the branch of a repository root | DUPLICATE | src/server/git/repository-route.test.ts:43 | high |
| 30 | gives the repository root for a subfolder | DUPLICATE | src/server/git/repository-route.test.ts:49 | high |
| 40 | gives detached and the short hash of HEAD on a detached HEAD | DUPLICATE | src/server/git/repository-route.test.ts:55 | high |
| 55 | gives none for a folder outside any repository | DUPLICATE | src/server/git/repository-route.test.ts:64 | high |
| 61 | gives none for a folder that does not exist | DUPLICATE | src/server/git/repository-route.test.ts:72 | high |
| 65 | gives none for a path that is a file | DUPLICATE | src/server/git/repository-detection.test.ts:238 | high |
| 71 | gives none when git is not installed | DUPLICATE | src/server/git/repository-route.test.ts:78 | high |
| 81 | rejects with a timeout GitError | DUPLICATE | fake runner, same rethrow as :76; src/server/git/repository-lookup.test.ts:76; real timeout src/server/git/git-runner.test.ts:158 | high |
| 87 | runs only rev-parse and read-form symbolic-ref, and leaves the index untouched | IMPLEMENTATION | src/server/git/repository-route.test.ts:112; src/server/git/git-runner.test.ts:53, :84 (no optional locks) | medium |

`src/server/git/repository-route.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 125 | answers the repositories below a plain folder in path order, with name, path and branch | DUPLICATE | src/server/git/repository-detection.test.ts:63; response shape :43 | medium |
| 143 | answers the repository around the folder first | DUPLICATE | src/server/git/repository-detection.test.ts:170 | high |
| 157 | leaves out the repositories in dependency folders and the submodules | DUPLICATE | src/server/git/repository-detection.test.ts:100, :122 | high |
| 169 | answers the git message on the failing repository and keeps the others | DUPLICATE | src/server/git/repository-detection.test.ts:253 | high |
| 183 | detects again at each request | DUPLICATE | route has no cache; src/server/git/repository-detection.test.ts:297; wiring e2e/git-explorer.spec.ts:1131 | medium |

`src/server/git/status-parser.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 42 | gives a staged rename with its old path | DUPLICATE | src/server/git/status-parser.test.ts:73 | high |
| 60 | gives an untracked record as unstaged untracked | DUPLICATE | src/server/git/status-parser.test.ts:73 | high |

`src/web/git/ChangesTab.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 88 | gives each path its full text as tooltip | DUPLICATE | same span and `pathText`; src/web/git/ChangesTab.test.tsx:82 | medium |
| 139 | shows the binary note for a binary file | DUPLICATE | src/web/git/DiffView.test.tsx:43; wiring src/web/git/ChangesTab.test.tsx:100, e2e/git-explorer.spec.ts:326 | high |
| 157 | shows the files as options of a list box "Changed files" | DUPLICATE | src/web/git/ChangesTab.test.tsx:315 + :59 | high |
| 201 | asks for no diff before a click | DUPLICATE | :100 requires exactly one call after the click; src/web/git/ChangesTab.test.tsx:100, src/web/git/diff-store.test.tsx:59 | medium |
| 395 | shows "Loading…" in the group of a repository with no answer yet | OBSOLETE | unreachable: `ChangesBody` in GitExplorerPanel.tsx shows one loader while any repository loads; real behaviour src/web/git/GitExplorerPanel.test.tsx:437 | medium |

`src/web/git/DiffView.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 55 | draws one table row per line, with the hunk header in a row of its own and no gutter | LOOK | pins tr/td structure; text already proven; src/web/git/DiffView.test.tsx:26, :71 | high |

`src/web/git/GitExplorerPanel.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 57 | shows "detached" and the short hash on a detached HEAD | DUPLICATE | src/web/git/RepositoryList.test.tsx:145; chip wiring :47 | high |
| 63 | shows a git error as an alert with its message | DUPLICATE | src/web/git/GitExplorerPanel.test.tsx:305 | high |
| 93 | says "No uncommitted changes" for a clean repository | DUPLICATE | src/web/git/ChangesTab.test.tsx:297, src/web/git/GitExplorerPanel.test.tsx:178 | high |
| 101 | shows the changes in the groups of the changes tab | DUPLICATE | src/web/git/ChangesTab.test.tsx:59, src/web/git/GitExplorerPanel.test.tsx:470 | high |
| 111 | shows a git error of the changes as an alert with its message | DUPLICATE | src/web/git/ChangesTab.test.tsx:308, src/web/git/GitExplorerPanel.test.tsx:437 | high |
| 169 | says "No commits yet" in "History" for a repository with no commits | DUPLICATE | src/web/git/HistoryTab.test.tsx:101; wiring e2e/git-explorer.spec.ts:1023 | medium |
| 248 | shows the icon button "Refresh" with its tooltip in the header | LOOK | button and name used by :257; tooltip in e2e/git-explorer.spec.ts:709 | medium |
| 350 | does not refresh when the first session list already holds an idle session | DUPLICATE | src/web/git/turn-end-watcher.test.tsx:142 | high |
| 384 | shows one repository as before: name, branch chip and "Refresh", with no repository list | DUPLICATE | src/web/git/GitExplorerPanel.test.tsx:47, :143, :257, :881 | high |
| 480 | reads the changes of every repository again on "Refresh" | DUPLICATE | src/web/git/changes-store.test.tsx:158, src/web/git/GitExplorerPanel.test.tsx:257, :489 | medium |
| 502 | does not refresh on a turn end of a session beside the repositories | DUPLICATE | src/web/git/turn-end-watcher.test.tsx:66; panel wiring :339 | high |
| 580 | labels the tip of each repository with the branch of the lookup | DUPLICATE | src/web/git/HistoryTab.test.tsx:498, :507; branch wiring src/web/git/GitExplorerPanel.test.tsx:616 | medium |
| 629 | reads the first history page of every repository again on "Refresh" | DUPLICATE | src/web/git/history-store.test.tsx:461, src/web/git/GitExplorerPanel.test.tsx:288 | medium |
| 837 | starts with no filter on another folder | DUPLICATE | src/web/git/repository-filter-store.test.tsx:81; folder wiring :822 | medium |
| 910 | while open it is exposed and not leaving | DUPLICATE | src/web/git/GitExplorerPanel.test.tsx:931 | high |

`src/web/git/HistoryTab.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 249 | shows the binary note for a binary file | DUPLICATE | src/web/git/DiffView.test.tsx:43; wiring :216, e2e/git-explorer.spec.ts:566 | high |
| 265 | calls onBack on "Back" | DUPLICATE | src/web/git/HistoryTab.test.tsx:134 | high |
| 388 | draws a history with no merges as one straight line in one lane | DUPLICATE | same four commits, same final checks; src/web/git/HistoryTab.test.tsx:415 | medium |
| 434 | labels only the first commit with the branch name | DUPLICATE | src/web/git/HistoryTab.test.tsx:498 | high |
| 441 | labels the first commit "detached" on a detached HEAD | DUPLICATE | src/web/git/HistoryTab.test.tsx:507 | high |
| 448 | shows no label without a branch | DUPLICATE | src/web/git/HistoryTab.test.tsx:507 | high |
| 548 | opens the commit detail on the root of the commit repository | DUPLICATE | src/web/git/HistoryTab.test.tsx:558 (harder case), hash :134 | medium |

`src/web/git/RepositoryList.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 68 | gives each entry the colour of its position | LOOK | same colour across views src/web/git/GitExplorerPanel.test.tsx:561; distinct :78 | high |
| 105 | places "All repositories" above the list | LOOK | position only; button behaviour src/web/git/RepositoryList.test.tsx:97, :134 | medium |
| 118 | calls onToggle with the root of the clicked entry | DUPLICATE | src/web/git/RepositoryList.test.tsx:125 | medium |

`src/web/git/changes-store.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 146 | asks no more after the answers | DUPLICATE | a 200 ms wait would not reveal polling; src/web/git/changes-store.test.tsx:87; no-poll e2e/git-explorer.spec.ts:662 (3 s) | medium |

`src/web/git/diff-store.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 183 | asks again for a new file and drops the answer for the previous file | DUPLICATE | shared `useDiffAt`; src/web/git/diff-store.test.tsx:90; commit re-ask :197 | medium |
| 208 | gives the message of an error answer | DUPLICATE | shared `readDiff`; src/web/git/diff-store.test.tsx:113; commit path src/web/git/HistoryTab.test.tsx:257 | high |
| 215 | gives the fallback message for %s | DUPLICATE | shared `readDiff`; src/web/git/diff-store.test.tsx:120 | high |

`src/web/git/history-merge.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 112 | gives no more when only a repository with no more pages is left | DUPLICATE | src/web/git/history-merge.test.ts:29 | high |

`src/web/git/history-store.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 274 | asks nothing on a new revision with no roots | DUPLICATE | src/web/git/history-store.test.tsx:65 | medium |

`src/web/git/repository-colors.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 20 | has a palette of 6 theme tokens | CANNOT-FAIL | no function involved | high |
| 25 | gives position %i the colour %s | LOOK | pins token names; cycling src/web/git/RepositoryList.test.tsx:78 | high |
| 36 | gives neighbours different colours | DUPLICATE | src/web/git/RepositoryList.test.tsx:78 | high |
| 53 | gives each token a light value other than its dark value | LOOK | style sheet text; no function involved | high |

`src/web/git/repository-filter-store.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 46 | starts with no filter | DUPLICATE | src/web/git/repository-filter-store.test.tsx:81 | medium |
| 89 | shares the choice of a folder between two mounts at the same time | DUPLICATE | misleading: toggles before the second mount, so it proves no live sharing; src/web/git/repository-filter-store.test.tsx:72 | high |

`src/web/git/repository-lookup-store.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 166 | is loading again after a folder change that follows an answer | DUPLICATE | src/web/git/repository-lookup-store.test.tsx:213 (stricter) | high |

`src/web/git/turn-end-watcher.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 36 | counts an external session the same as a hosted one | CANNOT-FAIL | the code never reads `external`; src/web/git/turn-end-watcher.test.tsx:23; e2e/git-explorer.spec.ts:662 uses an external session | medium |
| 162 | gives no signal for a session outside the repository | DUPLICATE | src/web/git/turn-end-watcher.test.tsx:41; src/web/git/GitExplorerPanel.test.tsx:339 | high |
| 168 | gives no signal while the roots are empty | DUPLICATE | src/web/git/turn-end-watcher.test.tsx:72 | high |
| 175 | signals for a turn end in the second of several roots | DUPLICATE | src/web/git/turn-end-watcher.test.tsx:60; src/web/git/GitExplorerPanel.test.tsx:489 | high |

#### Activity, subagents and external sessions: 82 to remove

`e2e/ended-external-sessions.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 222 | "Resume Here" on the open ended external session resumes it at once, with no warning | DUPLICATE | the '"Resume Here"' runs of :377 would hang if a warning appeared; only the exact URL check is lost; this file :377 | medium |

`e2e/external-session.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 343 | with an external session open, the needs-input snackbar shows whole in the window | DUPLICATE | same app-level snackbar; e2e/page-frame:306 (inside the window, not covered, hosted session open) | medium |

`e2e/external-sessions.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 147 | an external session that waits for a permission answer needs input and is counted | DUPLICATE | stricter version exists (group, badge, "1 needs input", "External"); e2e/session-entries:293 | high |
| 166 | an external session moves to "Ended" when its terminal process ends, without a reload | DUPLICATE | same flow, same no-reload check; e2e/ended-external-sessions:160 | high |

`e2e/open-session.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 119 | the terminal panel and the footer fill the main area below the header after the window changes size | DUPLICATE | refit is proven with the PTY size; the edge-to-edge check stays in :98; e2e/session-interaction:128; this file :98 | medium |
| 135 | a long path is cut with an ellipsis and its full text as tooltip, and the actions stay visible | DUPLICATE | newer, stricter tests; e2e/header-footer:269; e2e/session-view:155 | high |

`e2e/running-tool.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 116 | a hosted working session shows its running tool within 2 seconds | DUPLICATE | :187 shows two hosted tools with the same timeout; this file :187,147 | high |

`e2e/stall-signal.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 253 | with several running tools the signal names the one that started first, then "+2" | DUPLICATE | text + rule; src/web/activity/stall-text:13; src/server/activity/waiting-for:31,51; src/server/activity/turn-model:481 | high |
| 345 | a subagent with no agent type running a tool with no input shows the tool name alone | DUPLICATE | text + rule; src/web/activity/stall-text:25; src/server/activity/waiting-for:81 | high |

`e2e/subagent-conversation.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 429 | says "Conversation not available." when the conversation of the subagent cannot be read | DUPLICATE | client and server halves proven; src/web/external/ConversationBody.test.tsx:113; src/server/activity/subagent-conversation-api.test.ts:316; e2e/backend-reconnection.spec.ts:409 | medium |

`e2e/turn-panel.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 330 | says "No subagents running." with no "Ended" mark when the last turn ended with no subagent | DUPLICATE | same empty text; this file :631; src/web/activity/TurnPanel:88,106; src/server/activity/turn-tree:37 | medium |
| 348 | opens from the header button "Subagents", whose tooltip reads "Subagents", with the title "Subagents" | DUPLICATE | open + names proven; this file :250; src/web/activity/TurnPanelButton:12; src/web/activity/TurnPanel:70 | high |
| 472 | shows a subagent started by a subagent under the row of its parent, one level further right | DUPLICATE | :884 and :979 check nesting; :642 checks a child that arrives live; this file :884,979,642 | medium |
| 501 | drops the row of an interrupted subagent, and says "No subagents running." when it was the last one | DUPLICATE | row removal + interrupt rule; this file :524; src/server/activity/turn-route-api:311; src/web/activity/TurnPanel:106 | medium |
| 559 | shows the running tester of an ended analyst first, then the developer, both at the left edge | DUPLICATE | pure tree rule; src/server/activity/turn-tree:231; src/server/activity/turn-route-api:432 | medium |
| 598 | keeps the row of a running background subagent across turns, with nothing about turns | DUPLICATE | :933 has subagents of two turns ago; this file :933,642; src/server/activity/turn-route-api:397 | medium |
| 728 | shows the other fields of a subagent with no description and no model | DUPLICATE | unit cases; src/web/activity/SubagentCard:65; src/server/activity/turn-tree:435 | high |

`e2e/workflow-subagents.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 212 | a silent external session shows the tool its workflow agent runs in the stall signal, until the agent goes on | DUPLICATE | same chain; src/server/activity/workflow-subagents-api:281; e2e/stall-signal:230 | medium |
| 272 | puts a subagent started before the first agent of a workflow above the workflow group, launched earlier | DUPLICATE | server order rule; src/server/activity/workflow-subagents-api:403; src/server/activity/turn-tree:335 | medium |

`src/server/activity/live-activity-api.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 200 | gives the text of a running subagent that wrote after the main conversation, with the subagent type | DUPLICATE | same case; src/server/activity/activity-monitor:216 | high |
| 217 | keeps an idle entry at work while a subagent runs, and ends it when the subagent finishes | DUPLICATE | same case; src/server/activity/activity-monitor:265 | high |
| 233 | gives no latest text to an entry that needs input, has ended, or is idle with no running subagent | DUPLICATE | same rule; src/server/activity/activity-monitor:438,452,467; this file :341,353 | medium |
| 248 | shows no text of the previous turn, nor thinking, in a new turn | DUPLICATE | same case; src/server/activity/activity-monitor:480; src/server/activity/turn-model:91,101 | high |
| 263 | gives a subagent text with no type and no time when the metadata has no type and the line no timestamp | DUPLICATE | same case; src/server/activity/activity-monitor:237; src/server/activity/live-activity:160 | high |
| 380 | waits for Claude's response when no tool runs | DUPLICATE | same case; src/server/activity/activity-monitor:407; src/server/activity/waiting-for:21 | high |
| 389 | names the tool that started first and counts the others, without the calls that started the subagents | DUPLICATE | pure rule; src/server/activity/waiting-for:31,51; src/server/activity/turn-model:481 | high |
| 410 | gives the tool name alone for a subagent with no type and a tool with no input | DUPLICATE | pure rule; src/server/activity/waiting-for:81; src/server/activity/turn-model:449,493 | high |
| 424 | sends a session frame with the new last activity within 2 seconds of a subagent tool result | DUPLICATE | change + frame each proven; src/server/activity/activity-monitor:392; this file :310; src/server/activity/workflow-subagents-api:281; e2e/stall-signal:230 | medium |

`src/server/activity/live-activity.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 66 | asks the model for the subagents with sessionEnded true only when the session ended | IMPLEMENTATION | checks the argument passed to a fake; this file :60; src/server/activity/activity-monitor:467 | medium |
| 130 | gives the subagent text, not an older main text, when the turn ended and a subagent runs | DUPLICATE | same rule; this file :85,111; src/server/activity/activity-monitor:265 | medium |
| 136 | has no latestText when no conversation has a text | DUPLICATE | exact `toEqual` already excludes it; this file :43 | medium |
| 192 | has waitingFor "response" and no lastEventAt when the model has no call and no activity time | DUPLICATE | same exact result; this file :43 | high |

`src/server/activity/subagent-conversation-api.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 205 | sends the subagent conversation of an external session | DUPLICATE | the others also use external sessions; this file :216,238,280 | high |
| 369 | gives the full output of a subagent of an external session | DUPLICATE | same content route; this file :351,411 | high |

`src/server/activity/turn-model-steps.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 53 | lists the texts as plain text and the tool calls with name and first line of the main argument, in file order | OBSOLETE | output never used; no function involved | medium |
| 71 | cuts a text and a tool argument at 400 characters with an ellipsis | OBSOLETE | same; no function involved | medium |
| 81 | gives no step for an empty text, thinking or a user line, and leaves out a missing name or argument | OBSOLETE | same; no function involved (but see note 4.1) | medium |
| 98 | keeps the name and the argument of a call with no id, with no outcome | OBSOLETE | same; no function involved | medium |
| 105 | marks a call completed on its result, and error on an error result | OBSOLETE | same; no function involved | medium |
| 133 | gives a new array each time, the same object for an unchanged step and a new one for a changed step | OBSOLETE | same; no function involved | medium |

`src/server/activity/turn-model.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 45 | starts with no text and no subagent | DUPLICATE | trivial initial state; src/server/activity/activity-monitor:630 | medium |
| 120 | reads the lines of several calls as one stream | DUPLICATE | same behaviour; this file :59,91 | high |
| 314 | keeps only the latest text after thousands of steps | DUPLICATE | volume only; this file :131; src/server/activity/live-activity-api:275 | medium |
| 333 | starts with no activity time and no open call | DUPLICATE | trivial initial state; src/server/activity/live-activity:43 for the result | medium |
| 502 | keeps no closed call after thousands of steps | DUPLICATE | volume only; this file :423 | medium |

`src/server/activity/turn-route-api.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 301 | gives no group and no turn state when the last turn ended with no subagent | DUPLICATE | pure tree rule; src/server/activity/turn-tree:37; src/server/activity/activity-monitor:695; this file :187 | high |
| 343 | empties the tree when the hosted session ends | DUPLICATE | forwarding is proven apart; src/server/activity/activity-monitor:710; this file :521 | medium |
| 357 | puts a subagent started by a subagent inside the groups of its parent | DUPLICATE | pure tree rule; src/server/activity/turn-tree:141; this file :432 | high |
| 376 | keeps a running background subagent at level 0 across turns, with no turn state | DUPLICATE | same case; this file :397; src/server/activity/turn-tree:79 | medium |
| 466 | leaves out only the missing description and model of a subagent | DUPLICATE | pure rule; src/server/activity/turn-tree:435 | high |
| 500 | sends no frame of another session | DUPLICATE | :521 also feeds another session; this file :521 | high |

`src/server/activity/turn-tree.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 42 | carries no step of the main conversation and no turn state | DUPLICATE | exact `toEqual` elsewhere; this file :37 | high |
| 50 | reads the subagents as of an ended session only when the state is ended | IMPLEMENTATION | checks a fake's call log; src/server/activity/activity-monitor:710,695 | medium |
| 106 | gives no group and no subagent when every subagent ended | DUPLICATE | subset; this file :91,488 | medium |
| 151 | puts 20 subagents started in one message in one group | DUPLICATE | same rule, bigger n; this file :123,189 | high |
| 157 | keeps every group of a turn with many steps | DUPLICATE | same rule, bigger n; this file :123,329 | medium |
| 165 | keeps only the running members in a group, so one left is a group of one | DUPLICATE | same; this file :112; src/server/activity/turn-route-api:397 | high |
| 208 | keeps the agents of one workflow launch in one group | DUPLICATE | same message rule; this file :189,343; src/server/activity/workflow-subagents-api:337 | medium |
| 441 | never gives an end time | DUPLICATE | exact `toEqual` elsewhere; this file :405 | high |
| 467 | gives no current tool with no open call | DUPLICATE | exact `toEqual` elsewhere; this file :435 | high |

`src/server/activity/workflow-subagents-api.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 319 | ends the work of an idle session once Claude stops its workflow with TaskStop | DUPLICATE | stop rule + idle rule; src/server/activity/turn-model-workflow:119; this file :305 | high |
| 360 | keeps only the agent of the new launch of a resumed run, as the agent of the earlier launch is stopped | DUPLICATE | stop rule + filter rule; src/server/activity/turn-model-workflow:154; src/server/activity/turn-tree:91 | medium |

`src/server/external/external-session-scanner.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 78 | asks the check for the live files that are not hosted, with the hosted pids | IMPLEMENTATION | mock-call check; this file :236 | medium |
| 133 | notifies the change to needs_input when a busy session starts waiting | DUPLICATE | mapping + notification; this file :113,209 | medium |
| 458 | a second dismiss of the same id gives false | DUPLICATE | after the first it is an unknown id; this file :404,417 | medium |

`src/server/external/transcript-reader-entries.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 50 | reads only after the given offset | DUPLICATE | same; this file :40,64 | high |

`src/server/external/transcript-reader-main-argument.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 45 | leaves the card summary unchanged | DUPLICATE | regression guard, same cases; src/server/external/transcript-reader:116,122 | high |

`src/server/external/transcript-reader-sidechain.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 112 | reads the model from pickedEffortModel | DUPLICATE | subset; this file :118; src/server/external/transcript-reader-workflow:139 | high |

`src/server/external/transcript-reader-workflow.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 98 | finds the file of a workflow subagent in its run folder | DUPLICATE | subset; this file :105 | medium |

`src/server/external/transcript-reader.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 104 | takes the first string among the known input keys, in their order | DUPLICATE | source checked: `summaryOf` calls `mainArgumentOf`; src/server/external/transcript-reader-main-argument:12 | high |
| 112 | skips a known key whose value is not a string | DUPLICATE | same; src/server/external/transcript-reader-main-argument:21 | high |
| 299 | without a line offset, no item carries a reference | DUPLICATE | exact `toEqual` elsewhere; this file :52,81 | high |
| 363 | readItem reads the items that readFrom references | DUPLICATE | both halves + API; this file :317,347,355; src/server/activity/subagent-conversation-api:351 | medium |

`src/web/activity/ElapsedTime.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 37 | shows "1 h 05 min" for a moment 65 minutes ago | DUPLICATE | formatter case; src/web/activity/short-duration:31 | high |
| 65 | refreshes every shown time from one shared timer, at the same moment | DUPLICATE | overlap, partly IMPLEMENTATION; this file :53,100 | medium |

`src/web/activity/SubagentCard-open.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 47 | exports the state pill: "Running", "Finished", "Stopped" | DUPLICATE | same texts; src/web/activity/SubagentCard:76 | high |

`src/web/activity/SubagentCard.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 50 | shows the fields in the order type, state, description, model, duration, latest text, current tool | LOOK | order only; src/web/activity/SubagentCard:38 (fields) | high |

`src/web/activity/TurnPanel.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 153 | opens a new socket at each mount | DUPLICATE | store behaviour; src/web/activity/turn-store:105,276; src/web/activity/TurnPanel-conversation:145 | medium |

`src/web/activity/TurnTreeView.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 128 | shows only the rows of the groups, with no section and no text about turns | OBSOLETE | absence of removed UI; src/web/activity/TurnTreeView:53 | medium |
| 140 | shows every group of a turn with 300 groups | DUPLICATE | same with bigger n; src/web/activity/TurnTreeView:53 | medium |
| 160 | says only "No subagents running." before the first turn | DUPLICATE | same text; src/web/activity/TurnTreeView:150; src/web/activity/TurnPanel:88 | high |

`src/web/external/ConversationBody.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 54 | names the user items with userName and userAvatar | DUPLICATE | proven through the real caller; src/web/activity/SubagentConversation:74 | high |

#### Remote access and server start: 72 to remove

`e2e/android-install.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 177 | REQ-2: the maskable icon is opaque, and its mark stays in the central circle of 80 % | LOOK | pixel check of a static PNG. It does protect against Android cropping, so keep it if the icon will be redrawn; no function involved; serving and size at remote-application (PNG each-test, ~:925) | medium |
| 221 | REQ-18, REQ-19: a new password on the PC shows the login page in the reopened app, and the session keeps running | DUPLICATE | remote-disconnection:140; reopened app at :202 | medium |

`e2e/phone-screen.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 1410 | plan-unified_ui/REQ-93: the sheet rises with an effect, and with reduced motion it appears and goes at once | LOOK | the effect is look; reduced motion is proven for every screen, Subagents included; every-screen.spec:303 | medium |

`e2e/remote-notification-section.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 115 | REQ-9, REQ-10: a topic URL with another scheme shows the reason under the field, and the remote switch turns off and stays locked | DUPLICATE | RemoteNotificationSection:163,198 | medium |
| 134 | REQ-9: the other reasons show under the field, and an empty field shows none | DUPLICATE | fake bridge, no extra wiring; RemoteNotificationSection:133,198,210; topic-url-check | high |
| 186 | REQ-14, REQ-15, REQ-16: "Send test notification" is busy while the test runs, then the section shows "Test notification sent." | DUPLICATE | real send is in the desktop e2e; RemoteNotificationSection:295,314,361; desktop-remote-settings:296 | medium |
| 218 | REQ-17, REQ-18: a failed test shows its reason, without the token; a new press clears it | DUPLICATE | RemoteNotificationSection:326,336,346; desktop-remote-settings:319 | medium |
| 238 | in a browser the settings have no "Notifications" menu and "Updates" is last | DUPLICATE | src/web/settings/SettingsDialog.test.tsx:479 | high |

`e2e/remote-router-port.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 272 | REQ-57: settings saved with a public port by an earlier version load as active, and the next save drops the value | DUPLICATE | several server starts for a store rule; remote-access-store:45; remote-access-settings-route:232 | medium |

`src/server/claude-credentials-token.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 276 | on macOS with the default reader gives undefined when security fails, e.g. on a refused access | DUPLICATE | sum of two others; :193 + :335 | medium |
| 293 | on linux runs no command for the default folder with no credentials file | DUPLICATE | Linux function keeps its test; :176 | medium |

`src/server/installed-version-route.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 24 | answers 200 with the version given at registration, with no "v" added | DUPLICATE | proven on the real server; main-installed-version:109 | medium |
| 31 | gives the same version to every call | CANNOT-FAIL | value fixed at registration; main-installed-version:109 | high |

`src/server/main-attention.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 166 | gives an event with no waiting tool | DUPLICATE | sessions/attention-monitor:196 | medium |
| 376 | REQ-16: cuts a long final response to 100 characters | DUPLICATE | cut rule is a unit; excerpt wiring stays tested; sessions/plain-excerpt:66; attention-monitor:584 | medium |

`src/server/main-ended-external.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 230 | 404 session_not_found for an id that no one knows | DUPLICATE | :202; sessions/dismiss-session-route:52,153 | medium |

`src/server/main-installed-version.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 121 | answers when the release source cannot be reached | DUPLICATE | a hanging source is the stronger case; :129 | medium |
| 146 | rejects a request whose Host is not local | DUPLICATE | the guard is one global hook; local-access-guard:127,151 | medium |

`src/server/main-local-access.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 353 | the session list over HTTP from another local page gets only the 403, without the sessions | DUPLICATE | same request, exact 403 body; :257 | high |
| 387 | the folder listing from another local page is refused | DUPLICATE | global guard; :257; local-access-guard:143 | medium |

`src/server/main-project-marks.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 137 | a folder that does not exist is marked | DUPLICATE | other tests already use folders not on disk; :92,110 | high |
| 147 | a relative path is refused with invalid_path | DUPLICATE | folders/project-favorite-route:75 | medium |
| 253 | a folder that does not exist is removed | DUPLICATE | same; :174,215 | high |
| 263 | a relative path is refused with invalid_path | DUPLICATE | folders/project-remove-route:85 | medium |

`src/server/main-release-check.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 143 | runs the check once per start, whatever the source answers later | DUPLICATE | main-update-check:105; :127 | medium |
| 190 | gives none when the source refuses the connection | DUPLICATE | same launch answer asserted; main-update-check:127 | high |

`src/server/main-waiting-detail.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 121 | gives no waiting detail when the hook event has no tool input | DUPLICATE | sessions/session-state-tracker-waiting-detail:48; attention-monitor:1105 | medium |
| 131 | a new wait after an answer gives the detail of the new request | DUPLICATE | session-state-tracker-waiting-detail:54; attention-monitor:1091 | medium |

`src/server/main.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 156 | a slash command reaches the CLI unchanged | DUPLICATE | same raw byte path; :147 | medium |
| 178 | the user answer reaches the waiting CLI | DUPLICATE | same PERM/y/ANSWER flow; :386 | medium |
| 233 | answers on 127.0.0.1 | CANNOT-FAIL | beforeAll already needs health ok there; every test in the file | medium |
| 270 | rejects requests from a page of another origin | DUPLICATE | same POST with another foreign origin; main-local-access:275,362; local-access-guard:127 (evil.com) | high |
| 279 | rejects a hook event posted from a page of another origin | DUPLICATE | also checked there with no state change; main-local-access:376 | high |
| 290 | refuses the session events WebSocket from another origin | DUPLICATE | same; main-local-access:264,275 | high |
| 294 | refuses a WebSocket attach from another origin | DUPLICATE | same; main-local-access:264,318 | high |
| 334 | the list holds every started session | DUPLICATE | :342; main-local-access:186,295 | medium |
| 557 | a page of another origin cannot stop a session | DUPLICATE | same; main-local-access:376 | high |
| 647 | an unknown session or a missing folder is refused and starts no session | DUPLICATE | route unit has both cases; history/resume-session-route:59,74 | medium |
| 664 | a terminal session is offered with its first message and resumes in the client | DUPLICATE | same helper, label, time and resume args; :614,691 | high |
| 1096 | a bad reference, a reference to no tool item and an unknown session are refused | DUPLICATE | three error cases in the unit; external/item-content-route:65,82,91 | medium |
| 1111 | refuses a page of another origin | DUPLICATE | global guard; main-local-access:257 | medium |

`src/server/newer-version-route.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 73 | gives the same result to every call | CANNOT-FAIL | route returns one given promise; :32; main-release-check:127 | high |

`src/server/plan-limits-reader.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 62 | gives unavailable when the credentials file is missing | DUPLICATE | :55; claude-credentials-token:77 | medium |

`src/server/plan-usage-route.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 41 | answers 200 { status: "error" } on a failed read | DUPLICATE | :48,85 | medium |

`src/server/release-changelog-reader.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 138 | stops at a short page | DUPLICATE | that test is a short page with one call; :108 | high |
| 209 | logs no error on a failure | IMPLEMENTATION | only checks console.error is absent; failure result at :167 | medium |

`src/server/release-check.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 158 | logs no error on a failure | IMPLEMENTATION | same; failure result at :91 | medium |

`src/server/remote/login-register.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 126 | runs one timer for all the logins, and none without a login | IMPLEMENTATION | counts timers; expiry :61,75; no leftover timer remote-application:1002 | medium |
| 165 | endAll() with no login does nothing, and leaves no timer | IMPLEMENTATION | same; same | medium |

`src/server/remote/password-hash.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 31 | normalizes the text to NFC before the hash | DUPLICATE | credential-check:54 (both Unicode forms) | medium |

`src/server/remote/remote-access-control.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 106 | closes the port and its connections when the switch goes off | DUPLICATE | the other is a superset; :252 | high |
| 214 | is not in the address and restarts nothing: %j | OBSOLETE | the store drops publicPort at load, so the control never sees it; remote-access-store:45; remote-access-settings-route:232 | high |

`src/server/remote/remote-application.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 351 | several listeners share the services and take nothing from them when they register | IMPLEMENTATION | :173,1002 assert no service calls | medium |

`src/server/remote/remote-listener.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 95 | refuses a request that declares itself local | OBSOLETE | tests the default 403 app (see 4.1); remote-application:173 (local headers) | medium |
| 101 | refuses a malformed body as any other request | OBSOLETE | same; remote-application:277 | medium |
| 107 | refuses a WebSocket upgrade on %s with 403 | OBSOLETE | same; remote-application:173,379,396 | medium |
| 212 | rejects with EADDRINUSE when another program uses the port | DUPLICATE | remote-listener-bind:70; remote-access-control:140 (real occupied port) | medium |

`src/server/update-check-route.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 148 | asks the source with plain GETs carrying no credentials or cookie | DUPLICATE | both readers prove it; release-check:61; release-changelog-reader:108 | medium |
| 168 | reads the release list at the address next to the source only for a newer result | DUPLICATE | :60 | high |
| 180 | gives none with no changelog reading for a tag that is not newer | DUPLICATE | :85; main-release-changelogs:237 | medium |
| 186 | gives failed with no changelog reading when the source refuses | DUPLICATE | :94 | medium |

`src/server/version-rule.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 30 | decides on the first part that differs | DUPLICATE | already in the tables; :6,21 | high |

`src/web/remote/access-kind.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 134 | gives the kind of a PC that answers again after a request with no answer | DUPLICATE | timeout and retry at :118, recovery at :64; :64,118 | medium |

`src/web/settings/RemoteAccessSection.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 204 | says that a save failed and keeps the typed values | DUPLICATE | same message and typed text; :235 (save case) | high |
| 226 | says that the switch failed, and leaves it as it was | DUPLICATE | same message and unchanged switch; :235,255 | high |
| 318 | has no field for the port of the router | OBSOLETE | absence of a removed field; no function involved | medium |
| 411 | says nothing about port 443 with the certificate notice %s | OBSOLETE | absence of a removed text; no function involved; exact steps at :381 | medium |

`src/web/settings/RemoteNotificationSection.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 237 | leaves the page storage alone | IMPLEMENTATION | user fact is "the sound switch does not change"; e2e/remote-notification-section:77; e2e/desktop-remote-settings:225 | medium |
| 251 | shows the button "${TEST_BUTTON}" under "Access token (optional)" | LOOK | presence and DOM order; :228 | high |
| 267 | disables the button while the URL is %s: a click sends nothing | DUPLICATE | empty and invalid both there; :285 | medium |
| 277 | enables the button with a valid URL and the switch %s | DUPLICATE | off: :285; on: :326 presses it; :285,326 | medium |
| 374 | ignores an answer that arrives after the section unmounts | CANNOT-FAIL | React 18 (package.json ^18.3.1) no longer warns on a late setState, so console.error stays silent; no function involved | high |

#### Sessions, server: 102 to remove

`e2e/context-occupancy.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 197 | no figures before the first response | DUPLICATE | footer: e2e/header-footer.spec.ts:319; list: src/web/sessions/SessionList-usage.test.tsx:91; server: usage-api:97 | high |
| 213 | an ended session keeps its figures | DUPLICATE | footer: e2e/header-footer.spec.ts:333; list: src/web/sessions/SessionList-cost.test.tsx:102; server: src/server/sessions/usage-api.test.ts:137 | high |
| 236 | ${name} shows 150k tokens as 15% of 1M | DUPLICATE | context-window:9, :32, :66; display :166 | high |
| 247 | Opus 4.6 without the marker, Opus 4.5 and a non-Claude model show 75% | DUPLICATE | context-window:37, :61 | high |
| 257 | Opus 4.5 with 300k tokens shows 30% of 1M | DUPLICATE | same case as :166; context-window:71 | high |
| 265 | Opus 5.6 gets the warning highlight at 70% of 1M and the error highlight at 90% | DUPLICATE | thresholds: src/web/sessions/usage-format.test.ts (`usageLevelOf`); real highlight: :145 | high |

`e2e/estimated-cost.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 172 | prices 1-hour cache, cache with no duration and a long Haiku 5.5 prompt | DUPLICATE | usage-api:276; response-cost:21, :39, :46 | high |
| 208 | only unknown prices show "—" with the incomplete mark | DUPLICATE | src/web/sessions/SessionFigures-cost.test.tsx:51; src/web/sessions/usage-format.test.ts:80; src/server/sessions/response-ledger.test.ts:123 | high |
| 220 | no cost before the first answer, and "<$0.01" for a tiny one | DUPLICATE | e2e/header-footer.spec.ts:319; src/web/sessions/SessionList-cost.test.tsx:122; src/web/sessions/usage-format.test.ts:75 | high |
| 235 | an ended session keeps its cost | DUPLICATE | header-footer.spec.ts:333; SessionList-cost.test.tsx:102 | high |
| 254 | a session on Opus 5.6 shows its cost with no incomplete mark | DUPLICATE | price-list:16; display :138 | high |
| 266 | an unknown Claude model adds nothing to the cost and keeps the incomplete mark | DUPLICATE | :187, nearly identical | high |
| 283 | a session on Opus 5 keeps its cost with no incomplete mark | DUPLICATE | price-list:16 | high |

`e2e/tokens-consumed.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 153 | a response written on several lines counts once with its final output | DUPLICATE | response-ledger:31; usage-monitor:445 | high |
| 197 | /clear starts the tokens again from zero | DUPLICATE | usage-monitor:507; clearing push src/server/sessions/session-events-route-usage.test.ts:129; chip disappears live: e2e/context-occupancy.spec.ts:177 | medium |
| 214 | no tokens before the first response | DUPLICATE | header-footer.spec.ts:319 | high |
| 225 | an ended session keeps its tokens | DUPLICATE | header-footer.spec.ts:333 | high |

`src/server/sessions/attach-session-route.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 79 | writes nothing to the pty except the client input | DUPLICATE | same scenario (resize, no input); :93 (asserts empty input) and src/server/sessions/session-registry.test.ts:268 | high |

`src/server/sessions/attention-monitor.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 297 | keeps no history: a listener added after an event gets nothing | DUPLICATE | also proven on the real server; src/server/main-attention.test.ts:200 | medium |
| 341 | returns a copy of the list | IMPLEMENTATION | defensive copy; no function involved | medium |
| 565 | uses the system clock when no clock is given | DUPLICATE | the real server uses the default clock with time bounds; main-attention.test.ts:218 | medium |
| 740 | gives no event when the transcript shows an interrupt | DUPLICATE | hosted and external share `#checkTurnEnd`; :625 and main-attention.test.ts:434 (external) | medium |
| 993 | gives no event when the monitor has no registry | OBSOLETE | main.ts always passes one; no function involved; :1006 covers a missing session | medium |
| 1116 | has no waitingDetail with a tracker that gives no waiting detail | OBSOLETE | the real tracker always has the method; :1105 | medium |

`src/server/sessions/attention-route.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 94 | sends an empty list on connect when no session needs input | DUPLICATE | first frame of the next test is the same assertion; :100 | high |

`src/server/sessions/dismiss-session-route.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 81 | 404 session_not_found when the same session is dismissed a second time | DUPLICATE | a dismissed id is simply unknown; :52, and src/server/sessions/session-state-tracker-dismiss.test.ts:72 | high |

`src/server/sessions/favorite-session-route.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 121 | answers 204 again, and changes nothing, for the same request twice | DUPLICATE | idempotence lives in the store; src/server/sessions/session-favorite-store.test.ts:89 | medium |

`src/server/sessions/model-response.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 76 | gives the same result for the same line | CANNOT-FAIL | pure function compared with itself; :15 | high |
| 104 | keeps the two parts equal to the cache write | DUPLICATE | sums already follow from exact values; :88, :94 | high |

`src/server/sessions/plain-excerpt-max-length.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 6 | keeps a text of exactly maxLength characters | DUPLICATE | real caller tested at 400; src/server/activity/live-activity.test.ts:147 | high |
| 11 | cuts a longer text to maxLength - 1 characters and "…" | DUPLICATE | src/server/activity/live-activity.test.ts:147 | high |
| 18 | applies the limit to the plain text in code points | DUPLICATE | same code line whatever the limit; src/server/sessions/plain-excerpt.test.ts:70, :76 | medium |
| 26 | keeps the limit of 100 without maxLength | DUPLICATE | identical fact; src/server/sessions/plain-excerpt.test.ts:66 | high |

`src/server/sessions/price-list.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 62 | tells claude-opus-5 and claude-opus-5-5 apart | DUPLICATE | both rows checked with exact, different prices; :16 | high |
| 74 | gives the same result for the same id | CANNOT-FAIL | value compared with itself; :44 | high |
| 79 | records the date the prices were read | CANNOT-FAIL | checks a constant that no product code uses; no function involved | high |

`src/server/sessions/rename-session-route.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 97 | stores the name without the spaces at the start and end | DUPLICATE | the store trims; src/server/sessions/session-name-store.test.ts:102 (keep :126, it tests the route's own trimmed limit) | medium |

`src/server/sessions/response-cost.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 16 | prices 1,000 input and 2,000 output tokens of claude-opus-5-5 at $0.044 | DUPLICATE | same prices; :21, :32; src/server/sessions/response-ledger.test.ts:114 | high |
| 84 | gives the same result for the same response | CANNOT-FAIL | value compared with itself; :46 | high |

`src/server/sessions/response-ledger.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 77 | gives a copy of the totals | IMPLEMENTATION | defensive copy; UsageMonitor copies again; no function involved | medium |
| 172 | gives a copy of the cost | IMPLEMENTATION | same; no function involved | medium |

`src/server/sessions/running-tool-monitor.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 149 | takes the first line of the raw input of the last open call | DUPLICATE | rule of `runningToolOf`; src/server/sessions/running-tool.test.ts:53; wiring :118 | medium |
| 158 | gives the tool name only when the input has no main argument | DUPLICATE | same; src/server/sessions/running-tool.test.ts:44 | high |

`src/server/sessions/running-tool.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 83 | is pure and does not change the calls | IMPLEMENTATION | purity; no function involved | high |

`src/server/sessions/session-events-route-removal.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 60 | sends no removal to a page that closed its socket | CANNOT-FAIL | a closed client cannot receive frames, and `ws` drops the send silently even if the server never unsubscribes; src/server/sessions/session-events-route.test.ts:89 is the equivalent kept test | high |

`src/server/sessions/session-events-route-running-tool.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 148 | leaves runningTool out of the frames of a session with no tool | DUPLICATE | an undefined field vanishes in JSON; :112 | medium |

`src/server/sessions/session-events-route-usage.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 168 | sends no usage without the monitor | CANNOT-FAIL | the bare app never gets the usage source. Also drop the `bare` setup; no function involved | high |

`src/server/sessions/session-list-route-running-tool.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 51 | has no runningTool without a monitor | CANNOT-FAIL | same; :43 | high |

`src/server/sessions/session-list-route-usage.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 47 | leaves out usage when the monitor gives none | DUPLICATE | proven through the real monitor; src/server/sessions/usage-api.test.ts:97 | medium |
| 53 | gives no usage without the monitor | CANNOT-FAIL | no source to read from; no function involved | high |

`src/server/sessions/session-name-store.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 47 | counts Unicode code points, not UTF-16 units | DUPLICATE | constant plus helper; the limit is tested with emoji; :134, :151 | high |
| 169 | saves nothing when the store has no file | CANNOT-FAIL | asserts only `get`, never the "saves nothing" part; :102 | high |

`src/server/sessions/session-registry.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 91 | options.command wins over the environment variable | DUPLICATE | misleading: it deletes the variable first, so it proves no precedence. The option is used only by tests; nearly every other test in the file uses `command` | high |
| 137 | get returns undefined for an unknown id | DUPLICATE | trivial; src/server/sessions/attach-session-route.test.ts:54; src/server/sessions/stop-session-route.test.ts:61 | high |
| 175 | passes only --resume <sessionId> when settingsPath is not set | OBSOLETE | main.ts always sets settingsPath; :168, :99 | medium |
| 187 | gives the pid of the CLI process | DUPLICATE | other tests kill the process by that pid; :605, :614, :216 | high |
| 286 | resize resizes the pty | DUPLICATE | same check; :268 | high |
| 339 | first send is the snapshot with the output produced before attach | DUPLICATE | same first-frame check; :357; src/server/sessions/attach-session-route.test.ts:60 | high |
| 349 | then forwards live output | DUPLICATE | same; :382 | high |
| 404 | detaching every viewer never stops the process | DUPLICATE | same through the socket; src/server/sessions/attach-session-route.test.ts:121 | high |
| 418 | calls end() once when the process ends | DUPLICATE | `viewer.ended` is also checked elsewhere; :481; src/server/sessions/attach-session-route.test.ts:115 | medium |
| 530 | stop() after the process ended has no effect | DUPLICATE | same early return; :569; src/server/sessions/stop-session-route.test.ts:51 | medium |

`src/server/sessions/session-state-tracker-favorites.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 35 | has no favorite field on a session without the mark | DUPLICATE | same assertion; :57, :81 | high |
| 125 | notifies no session for the mark of a key nobody has | DUPLICATE | same; :57 (sets 'other') | high |

`src/server/sessions/session-state-tracker-names.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 159 | has the default label with no name store | DUPLICATE | base tracker tests have no store; src/server/sessions/session-state-tracker.test.ts:175 | high |

`src/server/sessions/session-state-tracker-waiting-detail.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 125 | gives a copy: changing the result changes nothing in the tracker | IMPLEMENTATION | defensive copy; :90 covers the value | medium |

`src/server/sessions/session-state-tracker.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 259 | lists every tracked session in start order, ended ones included | DUPLICATE | same real tracker; src/server/sessions/session-list-route.test.ts:30 | medium |
| 273 | reports lastActivity as an ISO-8601 UTC string | DUPLICATE | exact value checked; :48 | high |
| 288 | get returns undefined for an unknown id | DUPLICATE | trivial; src/server/sessions/session-state-tracker-dismiss.test.ts:26 | high |
| 301 | takes the session_id of a hook event, the last one wins | DUPLICATE | same field, other accessor; src/server/sessions/session-state-tracker-cause.test.ts:116; :326 keeps `liveClaudeSessionIds` | medium |
| 310 | takes it also from an event that changes no state, and notifies nothing for it | DUPLICATE | same; -cause.test.ts:137 | high |
| 318 | ignores an empty or non-string session_id | DUPLICATE | same; -cause.test.ts:126 | high |
| 335 | a resumed session has its Claude Code session id from the start | DUPLICATE | same; -cause.test.ts:110 | high |

`src/server/sessions/start-session-route.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 158 | 404 folder_not_found with a valid name sets no name | DUPLICATE | same request; no name can be set without a started session; :144 (last case) | medium |

`src/server/sessions/terminal-mirror.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 8 | snapshot contains data written right before the call | DUPLICATE | included in the case of 1 write; :17 | high |
| 41 | snapshot includes the scrollback, not only the visible screen | DUPLICATE | the 10,000-line test checks the first and last line; :49 | high |

`src/server/sessions/turn-reader.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 56 | locates the transcript with the folder and the Claude Code session id | IMPLEMENTATION | only checks a mock call; :62 (real reader) | high |
| 93 | gives the reply of Claude when it is the last item | DUPLICATE | same transcript shape and result; :62, :108 | high |

`src/server/sessions/usage-api.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 163 | lists the tokens of the main conversation and of the subagents, each response once | DUPLICATE | src/server/sessions/usage-monitor.test.ts:423, :445 | high |
| 176 | pushes a session frame with the new tokens within 2 seconds of a subagent response | DUPLICATE | :118; usage-monitor:469 | high |
| 192 | counts the responses from before the resume | DUPLICATE | usage-monitor:487 | high |
| 204 | starts the tokens again from zero after /clear | DUPLICATE | usage-monitor:507 | high |
| 217 | keeps the tokens of an ended session | DUPLICATE | :137; usage-monitor:235 | high |
| 258 | lists the cost of hosted and external sessions, subagents included, each response once | DUPLICATE | :97; usage-monitor:618 | high |
| 294 | marks the cost incomplete for a model with no known price, and gives no usd when no price is known | DUPLICATE | usage-monitor:628; src/server/sessions/response-ledger.test.ts:123 | high |
| 308 | pushes a session frame with the new cost within 2 seconds of a new response | DUPLICATE | :118 (the frame includes the cost) | high |
| 324 | keeps the cost of an ended session | DUPLICATE | :137; usage-monitor:235 | high |
| 348 | lists a 1,000,000 window for current models, unknown Claude models and the "[1m]" marker | DUPLICATE | src/server/sessions/context-window.test.ts:9, :32, :66; src/server/sessions/context-occupancy.test.ts:37 | high |
| 354 | lists a 200,000 window for older models, an empty id and a non-Claude id | DUPLICATE | context-window:37, :56, :61 | high |
| 360 | lists a 1,000,000 window for every model above 200,000 used tokens | DUPLICATE | context-window:71; context-occupancy:44 | high |
| 368 | prices $model at its list prices, at any prompt length | DUPLICATE | src/server/sessions/price-list.test.ts:16; src/server/sessions/response-cost.test.ts:21, :66 | high |
| 383 | adds nothing for an unknown Claude model and marks the cost incomplete | DUPLICATE | response-ledger:114; usage-monitor:628 | high |
| 393 | keeps the price of Opus 5 | DUPLICATE | price-list:16 (own row) | high |

`src/server/sessions/usage-monitor.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 267 | drops the old value when the Claude Code session id of a hosted session changes, then follows the new transcript | DUPLICATE | same mechanism, weaker data; :507 | high |
| 309 | publishes no value of a large transcript before its last chunk | DUPLICATE | same rule; :591, :286 | medium |
| 336 | reads no file in get | IMPLEMENTATION | counts calls on a fake; `get` is synchronous; no function involved | high |
| 435 | counts a response written on several lines once, with its final output | DUPLICATE | ledger rule; the later-poll test does the same in both files; :445; response-ledger:31 | medium |
| 527 | gives no tokens when no line carries a readable usage | DUPLICATE | parser rule; src/server/sessions/model-response.test.ts:40; :178 | medium |
| 540 | keeps the tokens of an ended session | DUPLICATE | that test compares the whole value; :235 | high |
| 553 | shows a new subagent response within 2 seconds with the default interval | DUPLICATE | same timer; :362 plus :469 | high |
| 644 | gives a cost with no usd when every model has no price | DUPLICATE | ledger rule; response-ledger:123 | medium |
| 653 | keeps the cost of an ended session | DUPLICATE | same whole value; :235 | high |

#### Sessions, web: 68 to remove

`e2e/favorite-session.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 476 | a failed request shows "Could not change the favorite mark." and does not mark the session | DUPLICATE | src/web/sessions/FavoriteButton.test.tsx:149 | medium |
| 501 | the route answers 204, 404 session_not_found and 400 invalid_favorite | DUPLICATE | API only; the UI tests here prove the wiring and the saved file; src/server/sessions/favorite-session-route.test.ts:56, :65, :129, :136 | medium |
| 568 | the unmarked star of the needs-input card shows on hover only | DUPLICATE | same star, on a row; :597 | medium |
| 582 | with a long folder name the name is cut and the star stays inside the entry, clear of the name and of "Rename" | DUPLICATE | e2e/session-filters.spec.ts:455 | high |
| 617 | a click on the outline star marks the session with a short pop and does not open it; no pop on unmark or on load | DUPLICATE | plus look; src/web/sessions/FavoriteButton.test.tsx:105, :176, :181, :218, :224; not opening: :491 | medium |

`e2e/favorites-filter.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 186 | the filter on shows the favorite empty states | DUPLICATE | src/web/history/ResumeDialog-filter.test.tsx:175, :184 | medium |

`e2e/hosted-session.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 123 | a session whose process has ended shows its header without "Interrupt" | DUPLICATE | src/web/sessions/SessionView.test.tsx:27, e2e/stop-session.spec.ts:79 | medium |
| 138 | the terminal panel shows the focus ring only while the terminal has the keyboard focus | DUPLICATE | e2e/session-view.spec.ts:195, e2e/feedback-states.spec.ts:446 | high |

`e2e/rename-pencil.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 184 | a row shows "Rename" on hover only, clear of its name, its label and its star | DUPLICATE | e2e/session-filters.spec.ts:455 (all card kinds at 180/316/480 px, hovered); hidden at rest e2e/rename.spec.ts:208 | high |
| 196 | the needs-input card shows "Rename" clear of its name, its label and its star | DUPLICATE | e2e/session-filters.spec.ts:455 | high |
| 206 | in a list ${width} px wide a long label is cut with an ellipsis before "Rename", in a row and in a card | DUPLICATE | no overlap is proven there, the ellipsis itself is not; e2e/session-filters.spec.ts:455; label cut e2e/session-entries.spec.ts:352 | medium |
| 245 | an ended row shows "Resume", "Dismiss" and "Rename" on hover, clear of each other | DUPLICATE | e2e/session-filters.spec.ts:455, e2e/dismiss-resume.spec.ts:369 | high |
| 257 | an external session that needs input shows "Rename" clear of its permission text | DUPLICATE | its fixture has this card (`ext-ask`); e2e/session-filters.spec.ts:455 | high |
| 269 | Tab reaches "Rename" with its focus ring, Enter opens the editor in place of the label, and the new name shows in place | DUPLICATE | same steps, more there; e2e/rename.spec.ts:208 | high |

`e2e/session-action-shortcuts.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 154 | "Cancel" in the confirmation opened by Alt+Shift+Q sends no stop and keeps the session working | DUPLICATE | e2e/stop-session.spec.ts:106 + :132 | high |
| 257 | Alt+N opens the new-session dialog, and after Esc Alt+H opens the resume history dialog | DUPLICATE | :274 | medium |

`e2e/session-cards.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 147 | a saved width of ${saved} px stays after a reload | DUPLICATE | e2e/list-width.spec.ts:252, :339 | high |
| 185 | the dot of a working session pulses; an idle dot does not | LOOK | decoration; no function involved; reduced motion :201 stays | medium |

`e2e/session-interaction.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 64 | the folder chooser opens on the home folder | DUPLICATE | the file's `openChooser` helper already checks the home path; :70 | high |
| 99 | "Interrupt" sends Esc and gives focus back to the terminal | DUPLICATE | e2e/hosted-session.spec.ts:103 | high |
| 164 | a path typed right after the chooser opens is the folder of the session | DUPLICATE | misleading: it waits for the listing, so it tests no race; :70; the real race is :174 | high |
| 237 | any other failure | DUPLICATE | same message; network abort here, 500 there; e2e/feedback-states.spec.ts:605 | medium |

`e2e/session-switch-transitions.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 371 | opening a session from the empty state cross-fades from the empty state to the session | LOOK | fade only; opening: e2e/layout.spec.ts:197; fade: :205 | medium |

`e2e/stop-session.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 92 | a session that needs input stops at once | DUPLICATE | src/web/sessions/StopSessionButton.test.tsx:29 + :79 | medium |
| 131 | confirming the stop of a working session ends it | DUPLICATE | opened by shortcut there, by menu here; e2e/session-action-shortcuts.spec.ts:132 + :106 | medium |
| 160 | a failed stop request shows its error and changes nothing else | DUPLICATE | e2e/feedback-states.spec.ts:518, src/web/sessions/StopSessionButton.test.tsx:67 | high |

`src/web/sessions/EndedEntryActions.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 18 | shows only "Dismiss" when not resumable | DUPLICATE | same fact in the list; src/web/sessions/SessionList.test.tsx:312 | medium |

`src/web/sessions/FavoriteButton.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 74 | with favorite %s it is a star-button placed by entry-favorite, marked %s | IMPLEMENTATION | class names; :51, :59 | high |
| 194 | pops when the mark arrives while its own mark request still runs | LOOK | corner case of a decorative effect; :176, :181, :218, :224 | medium |
| 204 | does not pop again when the mark goes off and on from elsewhere after a popped mark | LOOK | same; same | medium |
| 234 | does not pop after a failed mark request, even when the mark later comes from elsewhere | LOOK | same; same; the error itself :149 | medium |

`src/web/sessions/FavoriteIndicator.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 7 | is an image named "Favorite", with the tooltip "Favorite", holding one filled star svg | OBSOLETE | no app file imports the component; no function involved | high |
| 18 | is not focusable and has no button or link inside | OBSOLETE | same; no function involved | high |

`src/web/sessions/SessionFigures-cost.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 36 | does not show the cost label as text | DUPLICATE | exact text already asserted; :24 | high |
| 56 | shows no mark on a complete cost | DUPLICATE | same; :24 | medium |

`src/web/sessions/SessionHeader.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 91 | without a session shows no h2 or state pill, but still the notice and the actions | DUPLICATE | exact text already asserted; :44 | high |

`src/web/sessions/SessionList-card-lines.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 59 | shows no metrics line on a needs-input card with no usage | IMPLEMENTATION | absence of a wrapper; src/web/sessions/SessionList-usage.test.tsx:91, src/web/sessions/SessionList-cost.test.tsx:122 | medium |

`src/web/sessions/SessionList-cost.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 52 | shows the cost after the percentage, before the time | DUPLICATE | full order asserted elsewhere; src/web/sessions/SessionList-card-lines.test.tsx:39 | high |
| 71 | shows "<$0.01" below one cent | DUPLICATE | format rule; src/web/sessions/usage-format.test.ts:75, src/web/sessions/SessionFigures-cost.test.tsx:24 | high |
| 95 | shows "—" with the mark when no price is known | DUPLICATE | format + mark; src/web/sessions/usage-format.test.ts:80, :77 | medium |

`src/web/sessions/SessionList-favorite.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 62 | shows no FavoriteIndicator in the list, marked or not | OBSOLETE | absence of a dead component; no function involved | high |
| 90 | puts the star of the needs-input card inside the card | DUPLICATE | placement only; :44, e2e/favorite-session.spec.ts:341 | high |

`src/web/sessions/SessionList-latest-text.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 82 | puts "<subagent type>: " before the text in its own element | IMPLEMENTATION | element structure; :72, :90 | high |
| 128 | sits under the label and above the tool line, the progress bar and the figures | DUPLICATE | same order; src/web/sessions/SessionList-stall-signal.test.tsx:131 | medium |

`src/web/sessions/SessionList-motion.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 87 | plays the cascade on a mount with the list already loaded | DUPLICATE | same assertion at :101 and :305 | high |
| 323 | never plays the cascade again for an entry moved during it | LOOK | corner case of a decorative effect; :311 (cascade ends on any change) | medium |

`src/web/sessions/SessionList-rename.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 43 | puts "Rename" after the favorite button, "Resume" and "Dismiss" of an ended hosted entry | DUPLICATE | same button list; src/web/sessions/SessionList-favorite.test.tsx:79 | high |

`src/web/sessions/SessionList-usage.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 33 | shows the percentage on line 2 before the time | DUPLICATE | order; src/web/sessions/SessionList-card-lines.test.tsx:39 | high |
| 44 | shows the percentage on a %s entry (external: %s) | DUPLICATE | same states, stronger there; src/web/sessions/SessionList-cost.test.tsx:102 | high |

`src/web/sessions/SessionList.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 72 | shows the four group headings in order, as level-2 headings | DUPLICATE | src/web/sessions/SessionList-filter.test.tsx:66, src/web/sessions/session-order.test.ts:53 | high |
| 82 | hides the heading of an empty group | DUPLICATE | src/web/sessions/SessionList-filter.test.tsx:66 | high |
| 108 | lists each group in the given order, not by latest activity | DUPLICATE | src/web/sessions/SessionList-filter.test.tsx:66, src/web/sessions/session-order.test.ts:72, :113 | high |
| 116 | shows the status dot first, then the folder name, the state, the label and the relative time, in this order | DUPLICATE | src/web/sessions/SessionList-card-lines.test.tsx:39, src/web/sessions/RelativeTime.test.tsx:57 | high |
| 257 | shows an item for each of ten sessions | DUPLICATE | e2e/session-list.spec.ts:219 | high |
| 299 | with no status behaves as ready | IMPLEMENTATION | default prop; :55 renders with no status | medium |
| 343 | shows an ended external entry in the "Ended" group | DUPLICATE | :88, src/web/sessions/session-order.test.ts:82 | high |

`src/web/sessions/StateBadge.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 46 | draws the working, needs-input and idle dots differently | LOOK | compares class names; names at :18 | medium |

`src/web/sessions/live-session-store.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 202 | shows the favorite mark of a session event and drops it when a later event has none | DUPLICATE | the store replaces the whole object; :192, :212 | medium |
| 321 | keeps the external: true marker of external entries | DUPLICATE | fields pass through untouched; :192 | medium |
| 347 | is ready after an empty first list | DUPLICATE | same load path; :542 | medium |
| 553 | applies the events received while the new connection loads after its list | DUPLICATE | same connect code; :178, :308 | medium |

`src/web/sessions/session-order-store.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 26 | uses the key "ai-client.session-order" | CANNOT-FAIL | restates a constant; :78, :300; literal key at e2e/fixed-order.spec.ts:161 | medium |

`src/web/sessions/session-order.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 19 | puts needs_input first, each group by most recent activity | OBSOLETE | `orderSessions` is used only by its test; real order: `groupSessions` :53, :87, :106 | high |
| 31 | keeps the input order for equal keys | OBSOLETE | same; same | high |
| 38 | returns a new array and does not change the input | OBSOLETE | same; same | high |

`src/web/sessions/terminal-font-size-store.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 61 | has the limits 8 and 32 px, the default 13 px and the key "ai-client.terminal-font-size" | CANNOT-FAIL | restates constants; :67, :72, :100; key at e2e/font-zoom.spec.ts:9 | high |
| 82 | does not write at creation | DUPLICATE | its second expect checks a bare MemoryStorage and cannot fail; :126 | high |

`src/web/sessions/usage-format.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 85 | names the incomplete mark | CANNOT-FAIL | restates a constant; src/web/sessions/SessionFigures-cost.test.tsx:41, src/web/sessions/SessionList-cost.test.tsx:77 | high |

#### Projects, history and processes: 73 to remove

`e2e/board-dialogs.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 341 | the resume history has one radio row per past session under the path of its folder | DUPLICATE | resume-session.spec.ts:110, :140; dialogs.spec.ts:258 | high |
| 373 | the running-elsewhere warning says the risk and has the focus on "Cancel" | DUPLICATE | resume-session.spec.ts:140; dialogs.spec.ts:321; RunningElsewhereWarning.test.tsx:9 | high |

`e2e/dismiss-resume.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 360 | an ended session that never got a prompt offers "Dismiss" and no "Resume" | DUPLICATE | SessionList.test.tsx:312; session-state-tracker-dismiss.test.ts:105 | medium |

`e2e/favorite-project.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 130 | Space on the focused favorite button marks the project | DUPLICATE | native button, Enter proven; :108 | high |
| 141 | with C favorite, marking B gives B, then C, both with a star, then A | DUPLICATE | project-menu.spec.ts:56; project-list-store.test.ts:264 | high |
| 156 | "Remove Favorite" on C takes its star away and puts it back by last activity | DUPLICATE | end of :185 | medium |
| 171 | "Mark as Favorite" on a "Folder not found" row puts it at the top with a star, still marked "Folder not found" | DUPLICATE | project-menu.spec.ts:179; ProjectList.test.tsx:253; project-list-store.test.ts:274 | medium |
| 215 | when the server does not answer, the row shows "Could not change the favorite mark." under it and no star | DUPLICATE | ProjectFavoriteButton.test.tsx:123, :138 | medium |
| 238 | the outline star stays shown, busy, while its request runs, with the pointer away | DUPLICATE | busy state proven, the rest is opacity; ProjectFavoriteButton.test.tsx:106 | medium |

`e2e/history-search.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 138 | the dialog opens with an empty, focused search bar above the list | DUPLICATE | :388; ResumeDialog-filter.test.tsx:126 | high |
| 175 | the list updates at each keystroke | DUPLICATE | :151, :414 | medium |
| 189 | the search matches a substring anywhere in the label, ignoring case | DUPLICATE | :151 (mid-label, mixed case); ResumeDialog-filter.test.tsx:147 | medium |
| 230 | when nothing matches, the dialog says so and the bar shows "Clear Search" | DUPLICATE | :248; ResumeDialog-filter.test.tsx:194; the rest is button position | high |
| 265 | an emptied bar shows the full list | DUPLICATE | every round of :414 does it | high |
| 297 | a filtered session running in a terminal still asks for confirmation before resuming | DUPLICATE | the filter changes nothing in the flow; resume-session.spec.ts:140 | medium |
| 377 | Esc closes the dialog when the bar is empty and focused | DUPLICATE | project-menu.spec.ts:134 (Esc right after opening); dialogs.spec.ts:304 | high |

`e2e/processes.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 264 | "Refresh" shows a session started after the list loaded | DUPLICATE | ProcessesSection.test.tsx:127; process-list.test.ts:158; real request in :309 | medium |
| 295 | says "Could not load the processes." when the route fails, and "Refresh" loads again | DUPLICATE | ProcessesSection.test.tsx:72, :127; processes-client.test.ts:56 | medium |

`e2e/project-list.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 143 | a deleted folder stays in the list, with "Folder not found" and aria-disabled | DUPLICATE | ProjectList.test.tsx:119; project-session-start.spec.ts:198; project-menu.spec.ts:179 | high |
| 169 | a failed load shows "Could not load the projects." | DUPLICATE | ProjectList.test.tsx:85; project-list-store.test.ts:204 | high |
| 231 | "Sessions" brings the session list back with the active style | DUPLICATE | same `showSessions()`; :246; button in project-session-start.spec.ts:100 | medium |

`e2e/project-path.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 185 | with search text, the heading of the first rows in view stays at the top and changes at the second group | DUPLICATE | same sticky layout, other data; :175 | medium |
| 196 | with "Only Favorites" on, the heading of the first rows in view stays at the top and changes at the second group | DUPLICATE | same; :175 | medium |

`e2e/project-row.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 185 | a click on the outline star marks the project with a short pop, starts no session, and the pop never plays on load or from another page | LOOK | the function part is elsewhere; :257; favorite-project.spec.ts:185 | medium |

`e2e/project-search.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 202 | with "api" favorite, "ap" shows api, app, apex in the order of the full list | DUPLICATE | ProjectList.test.tsx:564 (same data) | high |
| 221 | "zzz" shows the empty state No projects match "zzz" and keeps the search bar | DUPLICATE | ProjectList.test.tsx:575 | high |
| 287 | choosing the project of a filtered list and "Start Session" starts a session in its folder | DUPLICATE | ProjectList.test.tsx:613; project-session-start.spec.ts:100 | medium |

`e2e/project-session-start.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 239 | a network failure shows "Could not start the session." and keeps the dialog open | DUPLICATE | SessionNameDialog.test.tsx:145; real failure :216 | high |

`e2e/remove-project.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 156 | Space on the focused remove entry takes the project out | DUPLICATE | :134 (Enter); previous-row focus ProjectList.test.tsx:378 | high |
| 237 | "Remove from the list" on a "Folder not found" row takes the row out | DUPLICATE | project-menu.spec.ts:179 | high |
| 263 | when the server does not answer, the row stays and shows "Could not remove the project." under it | DUPLICATE | ProjectList.test.tsx:326 | medium |

`e2e/terminate-process.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 198 | Esc closes the confirmation and the server keeps running | DUPLICATE | starts a whole second server for it; termination-margins.spec.ts:135; TerminateProcessDialog.test.tsx:113 | high |
| 213 | terminating a hanging fake Claude removes only its row | DUPLICATE | :154 also has a bystander; terminate-process-route.test.ts:128 | medium |

`e2e/termination-margins.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 114 | the backdrop of "Terminate the Process?" covers the whole window | LOOK | exact box; its cause (mount in the body) is proven; src/web/dialogs/Dialog.mount.test.tsx:70 | medium |

`src/server/folders/project-mark-store.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 161 | marks a folder that does not exist on disk | DUPLICATE | every `/work/...` case already uses missing folders; project-favorite-route.test.ts:56 | high |
| 178 | with a file, saves there | DUPLICATE | `load()` calls the same constructor with a file; :56, :82 | medium |
| 318 | remove deletes nothing on disk: the folder and its files stay | DUPLICATE | the route test is stronger (tree snapshot); project-remove-route.test.ts:64 | medium |
| 329 | removes a folder that does not exist on disk | DUPLICATE | every `/work/...` case already uses missing folders; src/server/folders/project-remove-route.test.ts:56 | high |

`src/server/history/external-session-check.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 129 | ignores invalid files, and is empty without a sessions folder | DUPLICATE | `runningSessionIds` only maps `runningSessions`; :57, :66 | medium |
| 140 | never opens a <pid>.<hash>.key file and writes nothing under claudeDir | DUPLICATE | same code path. Credential safety, so :78 and :95 MUST stay; :78, :95 | medium |

`src/server/history/past-session-list-route-favorites.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 42 | gives no favorite field once the mark is removed | DUPLICATE | an unmarked store equals an unmarked session; :32; past-session-favorite-route.test.ts:69 | medium |
| 50 | still marks a session whose list entry was dismissed (no live session holds its id) | DUPLICATE | exact same input as :32 (`liveIds` defaults to `[]`), nothing is dismissed; :32 | high |

`src/server/processes/mac-process-reader.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 139 | gives a different start mark to two runs that started one second apart | DUPLICATE | :134 pins the exact second; :134, :315 | medium |

`src/server/processes/process-kind.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 63 | gives test-server to an Electron instance of the app with the test environment | DUPLICATE | same rule on the default platform; :124 (macOS), :133 (Linux) | medium |

`src/server/processes/process-list.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 86 | gives a server no folder | DUPLICATE | exact `toEqual` of the row; :35 | high |

`src/server/processes/process-reader.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 161 | reads only the numeric entries of the folder | CANNOT-FAIL | the only extra folders have no `cmdline`, so they are skipped anyway; :156 has the same fixture | high |
| 261 | gives the start mark of ps lstart in UTC epoch seconds, and the start time in ms | DUPLICATE | reader proven directly; dispatch proven by the real-machine block; mac-process-reader.test.ts:385, :442; :225, :244 (macOS-only) | medium |

`src/server/processes/processes-route.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 36 | answers 200 with an empty list when no process runs | DUPLICATE | plain pass-through; :29; client processes-client.test.ts:41 | medium |

`src/web/folders/ProjectFavoriteButton.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 62 | with favorite %s it is a star-button, marked %s | LOOK | class names; state by name :46, :54 | high |
| 159 | does not pop on mount of a marked project | LOOK | only tracks the CSS class `pop`; no function involved | medium |
| 165 | pops when favorite turns true after its own mark press, and stops at the end of the animation | LOOK | only tracks the CSS class `pop`; no function involved | medium |
| 179 | pops when the mark arrives while its own mark request still runs | LOOK | only tracks the CSS class `pop`; no function involved | medium |
| 190 | does not pop again when the mark goes off and on from elsewhere after a popped mark | LOOK | only tracks the CSS class `pop`; no function involved | medium |
| 204 | does not pop when favorite turns true with no press of this button | LOOK | only tracks the CSS class `pop`; no function involved | medium |
| 211 | does not pop on unmark | LOOK | only tracks the CSS class `pop`; no function involved | medium |
| 222 | does not pop after a failed mark request, even when the mark later comes from elsewhere | LOOK | only tracks the CSS class `pop`; no function involved | medium |

`src/web/folders/ProjectList-motion.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 87 | plays the cascade when the rows first show after the load ends | DUPLICATE | hook src/web/motion/list-cascade.test.tsx:114; wiring at :75 | medium |
| 99 | plays the cascade again on a new mount | DUPLICATE | hook src/web/motion/list-cascade.test.tsx:164; wiring at :75 | high |
| 140 | plays no cascade when the store gives a new list | DUPLICATE | hook src/web/motion/list-cascade.test.tsx:140, 146 | medium |

`src/web/folders/ProjectList.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 141 | does nothing on a click on a row | OBSOLETE | renders without `onChoose`; the app always passes it (AppLayout.tsx:308); clicks :177 | high |
| 166 | renders again when the store goes from loading to ready | DUPLICATE | same subscription; :153 | high |
| 189 | shows no "New session" label on any row | OBSOLETE | absence of a label that was removed; no function involved | high |
| 197 | gives the folder path, and the row around it, no title | LOOK | absence of a tooltip; no function involved | medium |
| 225 | shows no FavoriteIndicator in a row; the favorite star is the button of the row item, filled on a favorite | OBSOLETE | component replaced; the rest is the fill of an icon; star names per row :243 | high |
| 237 | shows the favorite row first, in the store order | DUPLICATE | :564; project-list-store.test.ts:264 | high |

`src/web/folders/project-list-store.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 187 | gives the same snapshot object while the state does not change | DUPLICATE | already compared with `toBe`; :111 | high |
| 461 | a load that ends after a removal uses the current marks | DUPLICATE | same single path as favorites (`#showLoaded` → `markedProjectsOf`); :349 plus :395 | medium |

`src/web/folders/project-mark-live-store.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 153 | gives the same snapshot object until the next change | DUPLICATE | stability and change both checked elsewhere; :124, :114 | medium |

`src/web/history/ResumeDialog-filter.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 253 | draws a different star when on and when off | LOOK | shape of an icon; state by `aria-pressed` :137 (its comment cites "not by colour alone") | medium |
| 287 | is off again at the next opening | DUPLICATE | a fresh mount resets `useState`; only the app can prove it; e2e/favorites-filter.spec.ts:148, project-menu.spec.ts:134 | medium |

`src/web/history/ResumeDialog.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 31 | shows the compact AreaState "Loading…" while the past sessions load | IMPLEMENTATION | compares the HTML of an inner component; :11 | high |

`src/web/settings/ProcessesSection.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 148 | ignores a load that ends after unmount | CANNOT-FAIL | the body is empty after unmount whatever the load does; late answers :136 | high |
| 246 | Esc closes the confirmation and changes nothing | DUPLICATE | Esc → onCancel and onCancel → closed both proven; TerminateProcessDialog.test.tsx:113; :234; termination-margins.spec.ts:135 | medium |

#### Shell, settings, shortcuts: 131 to remove

`e2e/editable-shortcuts.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 190 | in the editing of "New session dialog", Alt+L, Shift+K and Alt+B are rejected with their reason and Alt+N stays | DUPLICATE | src/web/settings/ShortcutsSection.test.tsx:194, :383; src/web/shortcut-key-check.test.ts; on the Mac e2e/mac-shortcuts.spec.ts:162 | medium |

`e2e/installed-version.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 137 | REQ-13: the version is plain text, not a control | LOOK | no function involved | medium |
| 171 | no version text and no error when the version request fails | DUPLICATE | src/web/installed-version-loader.test.tsx:81; same file:147 | medium |

`e2e/navigation-shortcuts.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 305 | while the folder chooser is open, Alt+Down and Alt+1 open nothing | DUPLICATE | src/web/shortcut-keys.test.tsx:91; e2e/shortcuts-section.spec.ts:322, :342 | medium |
| 345 | a map key acts in the same event, is cancelled and stopped; any other key passes untouched | DUPLICATE | src/web/shortcut-keys.test.tsx:82, :137 | high |
| 371 | Alt+L with AltGr pressed runs nothing and passes untouched | DUPLICATE | src/web/shortcut-map.test.ts:294 | medium |

`e2e/newer-version-notice.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 147 | the notice sits under the top bar at the right, at most 320 px wide, and takes no focus | LOOK | position, size; src/web/newer-version/NewerVersionNotice.test.tsx:83 (focus) | high |
| 173 | REQ-7: "Close Update Notice" hides the notice and moves nothing else | DUPLICATE | plus placement; same file:184, :198 | medium |
| 243 | REQ-11: the session list shows while the newer version answer is still pending | DUPLICATE | e2e/installed-version.spec.ts:230; src/server/main-release-changelogs.test.ts:227 | medium |

`e2e/plan-usage.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 91 | the top bar has the button "Plan Usage", with an icon, a tooltip and no figure | DUPLICATE | src/web/PlanUsageButton.test.tsx:33, :41, :48 | high |
| 171 | the levels start at 70% and 90% | DUPLICATE | plus colour; src/web/plan-usage/PlanLimitRow.test.tsx:49 | high |
| 184 | reads again on every opening and shows "Loading…" instead of the earlier figures | DUPLICATE | src/web/plan-usage/plan-usage-store.test.tsx:126; same file:232 | medium |
| 250 | loads nothing once the popover is closed | DUPLICATE | src/web/plan-usage/plan-usage-store.test.tsx:104 | high |
| 271 | says "Plan usage is not available" and shows no row and no 0% on ${name} | DUPLICATE | src/web/plan-usage/plan-usage-store.test.tsx:88; src/web/plan-usage/PlanUsagePopover.test.tsx:78; same file:290 (real server) | high |
| 426 | every text is English in every state | DUPLICATE | exact texts in the plan-usage unit tests; src/web/no-italian-text.test.ts | high |

`e2e/release-changelogs.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 193 | REQ-10, REQ-15: a changelog link opens in a new tab and the page stays | DUPLICATE | src/web/newer-version/ChangelogText.test.tsx:116; e2e/newer-version-notice.spec.ts:161 | medium |

`e2e/settings-layout.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 25 | REQ-53, REQ-54, REQ-55: five menus in a vertical list on the left, the chosen one on the right, at the same popup size | LOOK | placement; src/web/settings/SettingsDialog.test.tsx:54; same file:127 | medium |
| 51 | REQ-53: "Appearance" shows the "Theme" group, then the "Window Look" group | DUPLICATE | src/web/settings/SettingsDialog.test.tsx:63 | high |
| 59 | REQ-58: every shortcut row takes one line, with the action on the left and the keys and buttons on its right | LOOK | placement; no function involved | medium |
| 96 | REQ-59: "Restore All" sits above the "Shortcut List" and stays in place while the list scrolls | LOOK | placement; src/web/settings/ShortcutsSection.test.tsx:132 | medium |
| 112 | REQ-60: "Updates" shows the installed version, the button and the result in one card | DUPLICATE | src/web/settings/UpdatesSection.test.tsx:58, :136; e2e/update-check.spec.ts:233 | high |

`e2e/settings-popup.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 109 | sits at the bottom of the navigation rail, below "Resume", and not in the list panel, in the "Sessions" and in the "Projects" view | LOOK | placement; src/web/NavigationRail.test.tsx:46 (order) | medium |
| 120 | stays visible with a list panel ${width} px wide | OBSOLETE | the button is now in the rail, not in the list; same file:131 | medium |
| 141 | keeps its place while the session list scrolls | OBSOLETE | same reason; same file:131 | medium |
| 154 | is named "Settings", shows the tooltip "Settings (Alt+S)" on hover and announces a dialog | DUPLICATE | src/web/SettingsButton.test.tsx:15; e2e/shortcuts-section.spec.ts:195 | high |
| 166 | a click opens the modal "Settings" popup on "Appearance", with the menus "Appearance", "Shortcuts", "Processes", "Remote access" and "Updates" | DUPLICATE | src/web/settings/SettingsDialog.test.tsx:33, :54, :63; e2e/shortcuts-section.spec.ts:214 | high |

`e2e/shortcuts-section.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 226 | the top bar has no "Keyboard Shortcuts" button, and no separate shortcuts panel opens | OBSOLETE | guards against a removed panel; no function involved | high |
| 309 | Alt+S then Esc at the prompt of an idle session type nothing in the CLI | DUPLICATE | same file:273; e2e/editable-shortcuts.spec.ts:128 | high |
| 358 | Ctrl+Shift+F, listed in the Terminal group, opens the terminal search box | DUPLICATE | e2e/navigation-shortcuts.spec.ts:323. **First move there** its last assertion (`not.toContainText('IN:')`, the key does not reach the CLI): the only other proof I found is e2e/mac-shortcuts.spec.ts:107, for the Mac keys | medium |

`e2e/sound-switch.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 70 | in the desktop page, the "Notifications" menu follows "Remote access", "Updates" is last, and its sound switch is on; a click turns it off at once | DUPLICATE | src/web/settings/SettingsDialog.test.tsx:473, :489, :540; same file:89 | medium |
| 151 | in a browser the settings have no "Notifications" menu, and "Updates" is last | DUPLICATE | src/web/settings/SettingsDialog.test.tsx:479 | high |

`e2e/update-check.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 141 | REQ-43, REQ-44, REQ-53: the "Updates" menu comes last and shows the installed version and the button | DUPLICATE | src/web/settings/SettingsDialog.test.tsx:54, :257 | medium |
| 184 | REQ-48: "View Release" opens the release page in a new tab | DUPLICATE | src/web/settings/UpdatesSection.test.tsx:101; same file:153 (href) | medium |
| 213 | the result stays across a tab change and goes with a new opening | DUPLICATE | src/web/settings/SettingsDialog.test.tsx:300, :316 | high |

`src/web/NeedsInputSnackbar.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 102 | shows only the last folder segment, in bold | DUPLICATE | plus bold (look); same file:93 | high |
| 109 | draws the box with the .vx-popup-glass class | LOOK | class name; no function involved | high |

`src/web/PlanUsageButton.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 62 | is a native button of type "button", so Enter and Space work | DUPLICATE | e2e/plan-usage.spec.ts:102 | high |

`src/web/dialogs/Dialog.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 53 | places the content between the title and the action row | LOOK | markup order; Dialog.test.tsx:103 (content and actions present) | medium |
| 80 | places the description before the content | LOOK | markup order; Dialog.test.tsx:64 | medium |

`src/web/dialogs/WarningDialog.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 14 | is a modal alert dialog | DUPLICATE | WarningDialog.tsx only passes tone="warning" and initialFocus="cancel" to Dialog; Dialog.test.tsx:114; settings/ShortcutsSection.test.tsx:300; settings/TerminateProcessDialog.test.tsx:44 (Cancel focused) | high |

`src/web/feedback/AreaState.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 25 | is a .vx-surface-1 block | LOOK | class name; no function involved | high |
| 48 | %s shows its default icon in the tile | LOOK | icon choice; no function involved | high |
| 53 | shows the given icon in place of the default | LOOK | icon choice; no function involved | medium |
| 66 | renders full by default, and compact differently | LOOK | size; no function involved | high |
| 73 | adds className to the block | IMPLEMENTATION | class name; no function involved | high |

`src/web/feedback/ErrorMessage.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 20 | shows the decorative circle-x icon before the text | LOOK | icon and order; aria-hidden comes from the shared base LucideIcon (Icons.tsx:4); icons/Icons.test.tsx:149 (same base) | high |
| 28 | adds className to its own classes | IMPLEMENTATION | class name; no function involved | high |

`src/web/feedback/ProgressIndicator.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 26 | shows the loader icon before the label | LOOK | icon and order; no function involved | high |
| 33 | adds className to its own classes | IMPLEMENTATION | class name; no function involved | high |

`src/web/icons/Icons.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 141 | %s renders one inline svg with the class "icon" | LOOK | shape of an icon; no function involved | high |
| 158 | %s paints only with currentColor | LOOK | shape of an icon; no function involved | medium |
| 171 | %s draws the shapes of the board | LOOK | shape of an icon; no function involved | high |
| 184 | %s draws the shapes of board "Sessione esterna" | LOOK | shape of an icon; no function involved | high |
| 193 | %s draws the shapes of board "Dialoghi" | LOOK | shape of an icon; no function involved | high |
| 198 | ChevronUpIcon draws the Lucide chevron-up | LOOK | shape of an icon; no function involved | high |
| 203 | ListTreeIcon draws the Lucide list-tree | LOOK | shape of an icon; no function involved | high |
| 210 | MinusIcon draws the Lucide minus | LOOK | shape of an icon; no function involved | high |
| 214 | CircleXIcon draws the circle of board "Sessione esterna" | LOOK | shape of an icon; no function involved | high |
| 245 | CircleAlertIcon draws the circle of the board | LOOK | shape of an icon; no function involved | high |
| 250 | CircleMinusIcon draws the circle and the bar of the board | LOOK | shape of an icon; no function involved | high |
| 325 | %s has a 1.75 line with round ends | LOOK | shape of an icon; no function involved | high |
| 331 | DotCloseGlyph is a cross: two diagonal strokes that cross at the centre | LOOK | shape of an icon; no function involved | high |
| 343 | DotMinimizeGlyph is a minus: one horizontal stroke through the centre | LOOK | shape of an icon; no function involved | high |
| 357 | %s is two filled right triangles on a diagonal that point %s | LOOK | shape of an icon; no function involved | high |

`src/web/installed-version-loader.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 67 | gives the version text of a 200 answer as it is | DUPLICATE | same answer path; same file:54 | high |

`src/web/list-width-store.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 33 | uses 180, 480 and 316 px for the list panel and 700 px for the main area | CANNOT-FAIL | repeats constants; :54, :93, :191; e2e/list-width.spec.ts:16, 300, 315, 327 | high |
| 46 | keeps a saved width of 224 px and does not overwrite it | OBSOLETE | old default, no longer special; same file:41, :74 | high |
| 218 | leaves the stored width as it is | CANNOT-FAIL | pure function that gets only numbers; same file:213; e2e/list-width.spec.ts:339 | high |

`src/web/motion/list-cascade.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 13 | gives a 40 ms step to a short list, starting at 0 | LOOK | exact timing; same file:26, :103 | medium |
| 17 | gives one delay per item position | DUPLICATE | same file:45, :103 | medium |
| 21 | gives 0 to a single item | DUPLICATE | same file:26 | medium |
| 35 | uses the whole room of a long list: the last delay is the limit minus the enter duration | LOOK | exact timing; same file:26 (limit) | high |
| 40 | rounds each delay to whole ms | IMPLEMENTATION | rounding is not visible; no function involved | high |
| 195 | mounts every item at once, from the first render | CANNOT-FAIL | the test's own Probe renders all keys; no function involved | high |

`src/web/needs-input-chime.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 26 | is a 16-bit mono PCM WAV at 24000 Hz | IMPLEMENTATION | format of a static file; e2e/needs-input-sound.spec.ts:78 (served and played) | high |
| 42 | peaks near 35 % of full scale | LOOK | sound "look" of a static file; no function involved | high |

`src/web/needs-input-sound.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 94 | returns at once while the sound still plays | CANNOT-FAIL | nearly impossible to fail; same file:83; e2e/needs-input-sound.spec.ts:78 | medium |
| 191 | plays nothing when the switch is turned on, only at the next request | DUPLICATE | same file:176; e2e/sound-switch.spec.ts:89 | high |

`src/web/newer-version/NewerVersionNotice.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 51 | puts "You have" on a new line after "is available." | LOOK | line break; same file:46 (text) | high |
| 146 | keeps the title, the versions, "View Release" and the close button outside the changelog area | IMPLEMENTATION | markup nesting; e2e/release-changelogs.spec.ts:265 | medium |

`src/web/newer-version/newer-version-loader.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 128 | does not hold the render while the request waits | DUPLICATE | same file:60 | high |

`src/web/phone-layout.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 35 | is active up to 600 px of width and only with touch as main pointer | CANNOT-FAIL | repeats a constant; e2e/phone-screen.spec.ts:1474 onwards (600 px with mouse, and 844 px with touch, give the PC layout) and its 320/375 px tests. The exact 600/601 px edge with touch is then unproven | medium |
| 40 | keeps every phone style inside one media block with the query of the constant | IMPLEMENTATION | style-sheet text; e2e/phone-screen.spec.ts:1474 onwards, only for one screen. Human choice: it is a cheap guard that phone styles never reach the PC | medium |

`src/web/plan-usage/PlanLimitRow.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 80 | shows 0% as a number, not as an empty text | DUPLICATE | plan-usage/PlanUsagePopover.test.tsx:61 | high |

`src/web/plan-usage/reset-time-format.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 65 | shows %s as %s | OBSOLETE | `lastReadText` has no caller in src; remove the function (reset-time-format.ts:26) and its spec line too; no function involved | high |

`src/web/popover-motion.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 48 | closes from the close button at once after it opens | DUPLICATE | plan-usage/PlanUsagePopover.test.tsx:86 | high |
| 55 | closes on Esc at once after it opens | DUPLICATE | plan-usage/PlanUsagePopover.test.tsx:92 | high |
| 64 | takes no focus when it opens | DUPLICATE | plan-usage/PlanUsagePopover.test.tsx:43 | high |
| 173 | "Close Update Notice" works at once after it appears | DUPLICATE | newer-version/NewerVersionNotice.test.tsx:74 | high |
| 193 | takes no focus when it appears | DUPLICATE | newer-version/NewerVersionNotice.test.tsx:83 | high |

`src/web/reserved-keys.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 85 | gives Claude Code, not the browser, for %s | DUPLICATE | same file:28 (all letters) | high |

`src/web/settings/SettingsDialog.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 99 | a click on "Shortcuts" shows the shortcuts section inside the popup, with one close button only | DUPLICATE | old separate panel; same file:87, :110, :43 | high |
| 268 | keeps the updates section out of sight behind another tab | DUPLICATE | same file:63 | medium |
| 502 | a click on "Notifications" shows both switches | DUPLICATE | same file:489, :110; e2e/sound-switch.spec.ts:89 | high |
| 530 | a click on the sound switch turns it off at once and keeps the popup open | DUPLICATE | same file:540; settings/SoundSection.test.tsx:35 | high |

`src/web/settings/ShortcutsSection.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 87 | is not a dialog: no dialog role, no aria-modal, no class shortcuts-panel and no title | OBSOLETE | guards against the old panel; no function involved | high |
| 113 | shows one row per ShortcutMap row, in map order, and no other row | DUPLICATE | same file:108 | high |
| 120 | shows one badge per modifier and key of the map | DUPLICATE | same file:108 | high |
| 126 | has no row for Enter or Esc | DUPLICATE | same file:108 | high |
| 149 | puts "Restore All" next to the title "Shortcuts", outside the "Shortcut List" region | LOOK | placement; same file:132 | high |

`src/web/settings/UpdatesSection.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 123 | shows the result %j inside the "Updates" card | DUPLICATE | plus card placement; same file:91, :101, :136 | high |

`src/web/shortcut-channel.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 112 | subscribes when enabled is not given | DUPLICATE | same file:47 | high |

`src/web/shortcut-keys.test.tsx`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 106 | blocks Alt+S while a dialog with the class shortcuts-panel is open | OBSOLETE | that panel is gone; same file:91 | high |
| 115 | blocks Alt+S while the settings popup is open | DUPLICATE | same file:91; e2e/settings-popup.spec.ts:239 | high |

`src/web/shortcut-map.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 153 | has no row for Enter or Esc | DUPLICATE | exact tables; :76, :96, :120 | high |
| 158 | groups the rows by area, in the order navigation, sessions, terminal, general | DUPLICATE | settings/ShortcutsSection.test.tsx:103, :108 | high |
| 164 | gives Shift to the keys that stop or dismiss a session | DUPLICATE | :96, :259 | high |
| 171 | gives every key Ctrl or Alt | DUPLICATE | :76, :96, :120 | high |
| 215 | gives every new key Alt and no Ctrl | DUPLICATE | :76, :96 | high |
| 231 | gives the command of Alt+%s | DUPLICATE | :307 with :76 | medium |
| 245 | gives the command of %s | DUPLICATE | :307 with :96 | medium |
| 265 | gives null for Alt+Shift+R and Alt+Shift+E | DUPLICATE | :278 | high |
| 327 | gives null for every terminal key of the map | IMPLEMENTATION | which of two functions answers; :315 | medium |
| 336 | matches Alt+S by physical key and not with AltGr | DUPLICATE | :271, :278, :294 | high |
| 571 | gives SHORTCUTS | DUPLICATE | :449 | medium |
| 579 | gives ["Alt+S"] for open-shortcut-settings | DUPLICATE | :487, :584 | medium |
| 591 | gives [] for a kind with no key | IMPLEMENTATION | input that cannot happen; no function involved | medium |
| 654 | gives every Mac key Cmd and no Option | DUPLICATE | :614 | high |
| 697 | gives the command of %s | DUPLICATE | :685 with :614 | medium |

`src/web/theme/motion.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 63 | sets 300ms enter, 200ms exit and 600ms cascade | LOOK | exact durations; no function involved | high |
| 70 | keeps every effect within 300ms and the cascade within 600ms | LOOK | durations; no function involved | medium |
| 76 | sets a soft enter deceleration and a soft exit acceleration | LOOK | easing; no function involved | high |
| 86 | declares the tokens on :root only | IMPLEMENTATION | style-sheet text; no function involved | high |
| 92 | is overridden by no theme or look, only by the reduced-motion rule | IMPLEMENTATION | style-sheet text; same file:104 (reduced motion) | medium |

`src/web/theme/theme-store.test.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 50 | uses the key ai-client.theme | CANNOT-FAIL | constant; same file:256; e2e/settings-popup.spec.ts:183 | high |
| 92 | toggles the first-start theme to light | DUPLICATE | same file:42, :79 | high |
| 141 | saves the first-start theme when it is chosen | DUPLICATE | same file:129 | high |
| 176 | moves the mark and saves before calling the listeners | DUPLICATE | same file:112 | medium |
| 187 | changes the theme and calls the listeners when setItem throws | DUPLICATE | `toggle()` only calls `setTheme()` (checked in source); same file:148 | high |
| 203 | changes the theme and calls the listeners with no storage | DUPLICATE | same reason; same file:164 | high |
| 373 | without a change argument applies the change at once | DUPLICATE | same file:112 | high |

#### Look, layout and motion e2e: 67 to remove

`e2e/cascading-lists-transitions.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 181 | the session list enters in cascade at app start and the last entry is on screen within the cascade limit | LOOK | shape and timing of an effect; src/web/sessions/SessionList-motion.test.tsx:75; src/web/motion/list-cascade.test.tsx | medium |
| 192 | the session list enters in cascade again when the Sessions view shows | LOOK | shape of an effect; src/web/sessions/SessionList-motion.test.tsx:75, 101 | high |
| 308 | the project list enters in cascade each time the Projects view shows | LOOK | shape of an effect; src/web/folders/ProjectList-motion.test.tsx:75 | high |
| 326 | typing in the search filters the project rows at once, ends the cascade and never replays it | LOOK | filtering: e2e/project-search.spec.ts:120; no replay: src/web/folders/ProjectList-motion.test.tsx:130 | medium |

`e2e/dark-blue-theme.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 164 | Settings > Appearance offers Light, Dark and Dark Blue, and checks the active one | DUPLICATE | same fact in a unit; settings/ThemeSection.test.tsx:13, 23 | high |
| 179 | choosing Dark Blue with a session open restyles the client and the terminal at once, keeping the session, the dialog and the list scroll | DUPLICATE | same journey; settings-popup:183 (dialog, session, scroll); light-terminal:213 (terminal colours, connections) | high |
| 246 | with nothing saved the client starts in Dark Blue, and the theme shortcut cycles Light, Dark, Dark Blue | DUPLICATE | two covered facts; remembered-theme:61, 65; settings-popup:297 | high |
| 265 | Dark Blue uses the dark colour scheme on a light system | DUPLICATE | color-scheme checked at first frame; remembered-theme:61, 131 | high |
| 277 | with sessions in every state and one open, all text reaches 4.5:1 | DUPLICATE | contrast in all 3 themes elsewhere; session-filters:517, every-screen:291, unified-look:46 | medium |
| 300 | every control reached with Tab in Dark Blue shows a visible focus | DUPLICATE | also weak: any box-shadow passes; every-screen:355, shared-shapes:141, 152 | high |

`e2e/dialog-transitions.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 172 | Settings fades and zooms in on open, Esc closes it at once and it zooms out while fading | LOOK | keyframes; dialogs/Dialog.motion.test.tsx:59-140, every-screen:303 | high |
| 196 | the ${label} dialog fades and zooms in, and out on close | LOOK | keyframes; same | high |
| 263 | the "Terminate" warning dialog fades and zooms in, and out on "Cancel" | LOOK | keyframes; same; Cancel in dialogs:365 | high |
| 279 | with reduced motion the "Terminate" dialog appears and goes with no effect, and the dot stays still | DUPLICATE | reduced motion proven more broadly; every-screen:303, session-cards:201, Dialog.motion.test.tsx:131 | medium |

`e2e/dialogs.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 121 | has the actions "Start Session" and "Cancel", and the path field has the focus | DUPLICATE | buttons in a unit, focus in two e2e; folders/FolderChooser.test.tsx:22, popup-size:116, feedback-states:785 | medium |

`e2e/english-ui.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 129 | the page declares English and the tab title is "Vexel for Claude" | DUPLICATE | identical assertions; session-interaction:57 | high |
| 136 | the empty page shows the English frame, empty state and accessible names | OBSOLETE | translation check; layout:187, no-italian-text.test.ts | high |
| 151 | the rail "+" opens the English new-session dialog, and the rail and the close control have English names | OBSOLETE | names in units; FolderChooser.test.tsx:13, 22; NavigationRail.test.tsx:46; dialogs:195 | high |
| 172 | a relative path and a missing folder show English errors in the new-session dialog | DUPLICATE | exact messages asserted elsewhere; session-interaction:218, 224 | high |
| 192 | at 1280 px the list shows "2 need input", "Needs Input", "Running" and "Just now", each inside its element | DUPLICATE | texts and fit elsewhere; session-filters:124, 455; session-entries:132, 320; page-frame:189 | medium |
| 231 | one session needing input reads "1 needs input" | DUPLICATE | same text; page-frame:189, session-list:96 | high |
| 240 | an open working session shows "Interrupt", "Terminate session" in its menu, no key hint and an English stop confirmation | DUPLICATE | same message and menu action; dialogs:365, 402; header-footer:173 | high |

`e2e/feedback-states.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 551 | a start in a folder that does not exist keeps the chooser open with "The folder does not exist." | DUPLICATE | same action and message, against the real server; session-interaction:212 | high |
| 705 | a conversation that closes before its first frame shows "Conversation not available." | DUPLICATE | the other also proves there is no retry; backend-reconnection:409 | high |

`e2e/header-footer.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 406 | "Interrupt" sends Esc, gives the focus to the terminal and keeps its name with no tooltip | DUPLICATE | e2e/hosted-session.spec.ts:103; only the missing tooltip is extra | high |

`e2e/layout.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 246 | the top bar holds the brand above the page; the list panel holds the title "Sessions" and the counter above the list | LOOK | position of texts; no function involved | high |
| 271 | the session list and the open session are visible side by side | DUPLICATE | layout fit checked with a session open; layout:312, page-frame:171 | medium |

`e2e/light-theme.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 197 | choosing "Light" in the settings changes the theme at once, without a reload | DUPLICATE | same click and check; settings-popup:183 | high |
| 215 | switching to light keeps the open session running, its connection and the list scroll position, and the terminal panel turns light | DUPLICATE | same facts split over two tests; settings-popup:183, light-terminal:213 | medium |

`e2e/list-polish.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 152 | a working session shows name, "Running", then the line pill cut with "…", and the buttons on the right | LOOK | order and cut; header-footer:173, 269; session-view:155 | high |
| 173 | an external session shows its state pill right after the name, and "Read-only" on the right | LOOK | order; header-footer:246, session-view:178 | high |

`e2e/list-width.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 231 | with no saved width the list panel is 316 px wide and nothing is saved | DUPLICATE | store default; list-width-store.test.ts:54, 65, 74 | medium |
| 396 | in a 1100 px window the Right arrow stops at 292 px | DUPLICATE | same limit; list-width:327, 360; list-width-store.test.ts:191 | medium |
| 416 | after a drag the terminal of the open session fits the main area again and the CLI gets the new columns | DUPLICATE | weaker version; terminal-width:195 | high |

`e2e/motion-common-rules.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 213 | every effect of a journey through all seven effects lasts at most 300 ms, and the list cascade ends within 600 ms | LOOK | durations are constants of the style sheet; no function involved | high |
| 233 | with reduced motion every change of the journey happens at once, in ${theme} with the ${look} look | DUPLICATE | every step has its own reduced-motion test; every-screen:303, theme-change-transitions:229, session-switch-transitions:400, git-explorer-transitions:323, cascading-lists-transitions:242; motion.test.ts:104 | medium |
| 254 | when the app starts, nothing that shows plays an opening effect; only the list cascade plays | DUPLICATE | per area elsewhere; theme-change-transitions:159, session-switch-transitions:389, git-explorer-transitions:305 | medium |

`e2e/page-frame.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 126 | at 1440 px the top bar shows the brand, the rail its actions and no logo, the panel "Sessions", and "New Claude Code Session" opens the dialog | LOOK | brand position; the click is tested; dialogs:195, session-interaction:57, NavigationRail.test.tsx:46 | high |
| 143 | "Resume" in the rail opens the resume history | DUPLICATE | every resume test opens it so; dialogs:258 | high |
| 161 | the list panel holds no "New Session" or "Resume Session" button and there is no complementary sidebar | OBSOLETE | absence of an old design; no function involved | high |
| 386 | a second session that starts to need input replaces the first one in a single snackbar | DUPLICATE | pure rule in a unit; NeedsInputSnackbar.test.tsx "replaces the shown session with a session that starts to need input"; wiring in the other page-frame snackbar tests | medium |

`e2e/popover-transitions.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 208 | the Plan Usage popover drops from its button with a fade on open, and lifts back while it fades out on close | LOOK | keyframes; plan-usage:121, popover-transitions:230 | high |
| 284 | "No session needs input" slides up with a fade, and after 4 s slides down while it fades out | LOOK | keyframes; navigation-shortcuts:267 | high |
| 302 | pressing the shortcut again while the toast shows keeps the same toast with no new enter effect | LOOK | restart of the 4 s is tested; navigation-shortcuts:291 | high |

`e2e/popup-mark.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 248 | marking a row keeps the selected row | DUPLICATE | same steps in a unit; history/ResumeDialog-favorite.test.tsx:164 | high |
| 369 | the outline star shows only on row hover, the filled star always, right after the label on the same line | LOOK | opacity and position; popup-mark:308 (visible on focus), 214 (hover and click) | medium |

`e2e/remembered-theme.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 151 | a saved ${value} theme wins over Dark Blue: the reload shows ${value} from the first frame, never dark-blue | DUPLICATE | same first-frame checks in this file; remembered-theme:104 (dark), 120 (light) | medium |
| 162 | a theme change sends nothing to the backend | IMPLEMENTATION | the user fact is "each browser keeps its own"; remembered-theme:177 | medium |
| 222 | the served page runs the theme script in the head before any style | IMPLEMENTATION | regex on the HTML; the effect is tested; remembered-theme:61, 104, 120, 131 | medium |

`e2e/studio-dark.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 112 | the top bar shows the "VX" mark, "Vexel for Claude" and only "Plan Usage" | LOOK | exact button list elsewhere; settings-popup:297 | high |
| 124 | the rail and the list panel show no logo and no brand | OBSOLETE | absence of an old design; no function involved | high |
| 149 | one session needing input gives a "1" on "Sessions" and "1 needs input" over the list | DUPLICATE | also goes up, down and to zero there; page-frame:189 | high |
| 167 | with reduced motion the working dot does not pulse | DUPLICATE | identical; session-cards:201 | high |
| 183 | an external needs-input row says "External" and what it waits for, with no "Reply" | DUPLICATE | e2e plus unit; session-entries:293; sessions/SessionList.test.tsx:214 | high |
| 201 | a click on the close button closes the new-session dialog and the open session does not change | DUPLICATE | shared Dialog close button; settings-popup:286, session-interaction:153 | medium |
| 216 | Tab from "Start Session" wraps to the close button inside the dialog | DUPLICATE | stronger wrap test; dialogs:223 | high |
| 228 | a click on the close button closes the resume dialog | DUPLICATE | shared Dialog close button; settings-popup:286 | medium |

`e2e/tab-change-transitions.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 195 | each real tab change fades the new panel in with a small rise; the panel shown at open and a click on the selected tab play nothing | LOOK | keyframes; tab-change-transitions:228 | high |
| 284 | clicks and arrow keys fade the new section in with a small rise; the section shown on open and a click on the chosen item play nothing | LOOK | keyframes; tab-change-transitions:321; settings/SettingsDialog.test.tsx:130; settings-popup:239 | high |
| 378 | with reduced motion the new section shows at once with no effect | DUPLICATE | the walk visits all Settings tabs with reduced motion; every-screen:303 | high |

`e2e/terminal-width.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 273 | REQ-9: a size change while a CSS transition of the main view runs gets the right width when the transition ends, with one resize | IMPLEMENTATION | injects a CSS transition the app does not have; sessions/SessionView.fit.test.tsx:257, 277; real effects in terminal-width:175, 222, 248 | medium |
| 549 | plan-terminal_clip REQ-5, REQ-11: after maximize and restore three times in quick succession the terminal has the right width for the final window | DUPLICATE | a harsher burst exists; terminal-width:573, 524 | medium |

`e2e/top-bar.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 23 | ${look} look: the top bar shows no "New Session" button and only "Plan Usage" | OBSOLETE | absence of an old button; settings-popup:297 | high |
| 35 | the rail "+" opens the new-session dialog | DUPLICATE | dialogs:195, session-interaction:153 | high |
| 44 | the new-session shortcut Alt+N opens the new-session dialog | DUPLICATE | dialog-transitions:213 presses Alt+N and checks the dialog | high |

`e2e/unified-look.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 190 | the plan usage sheet says that the usage is not available, with no figure | DUPLICATE | e2e/plan-usage.spec.ts:290 (real server) | high |

`e2e/visual-language.spec.ts`

| Line | Test | Kind | Why, and what still covers it | Sure |
|------|------|------|------|------|
| 77 | the client is dark on a light system and does not change when the system turns dark | CANNOT-FAIL | dark is saved and the system turns to dark too, so following the system would still pass; remembered-theme:61, 104 | high |

### Tests to trim: 174

The test stays; only the listed checks go.

`e2e/board-dialogs.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 173 | "Recent" has no maximum, and only the dialog body scrolls | the exact 16 px checks (:190-191) and use "inside the window" | 14 rows, reachable last row, fixed field and buttons |

`e2e/cascading-lists-transitions.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 253 | a new session slides in, a dismissed one fades out with no click, and the others play nothing | class, opacity and frame checks | new session appears; leaving entry takes no click and disappears |

`e2e/clickable-links.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 203 | REQ-2, REQ-4, REQ-5: a hyperlink shows its hidden address in a tooltip and opens with Ctrl+click | 12 px tooltip position | tooltip and its text |
| 241 | REQ-13: links and the address tooltip are readable on the terminal panel in the ${theme} theme | `link.underline == link.colour` | contrast ratios |

`e2e/desktop-list-width.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 93 | a width set by dragging the edge survives an app restart and shows from the first frame | the 316 px default (line 99; already in src/web/list-width-store.test.ts:65) | drag, restart, same width from the first frame. The 416 values then need to come from the measured start width |

`e2e/desktop-window.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 283 | error state: output lines as plain monospace rows in order | the `fontFamily` check (line 291) | each line on its own row, in order, no HTML interpreted |
| 323 | REQ-1, REQ-3, REQ-4, REQ-9: starts the backend and shows the client page within 5 seconds | the exact outer size (lines 342-345) | start, URL, health, single visible window, auto-maximize undone (the poll at 333-338), no Node access |
| 637 | plan-dark_blue_theme/REQ-32, REQ-35: ${choice} chosen in the window survives a restart with no Dark Blue mark; the startup page stays light; the browser keeps Dark Blue | the startup `colorScheme` check (lines 664-667) and that part of the title | persistence, no flash of another theme, separate browser choice. Keep the LOADING wait |
| 856 | REQ-24, REQ-34, REQ-28 to REQ-31, REQ-40: a new profile shows macOS buttons at the left; the Windows-style buttons at the right drive the window | button positions (lines 866-868, 875-878; already in windows-look.spec.ts:387) | first-start look, exactly three buttons, real maximize, minimize and close |

`e2e/dismiss-resume.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 369 | the actions show on hover, and while "Dismiss" runs both are disabled and a press on "Resume" sends nothing | "opacity 0 when not hovered" and the titles | visible on hover, busy/disabled, no request |

`e2e/drag-reorder.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 166 | the user moves a session to the top with drag and drop, with a line where it lands | the opacity checks; loosen the helper `dropLines` (:64), which also pins 2px, colour and full width | position, landing place and order |
| 234 | the user moves a needs-input card inside its group | the opacity checks; loosen the helper `dropLines` (:64), which also pins 2px, colour and full width | position, landing place and order |
| 267 | a drop on another group or outside the list changes nothing | the opacity checks; loosen the helper `dropLines` (:64), which also pins 2px, colour and full width | position, landing place and order |
| 302 | a session that changes group during the drag is not moved | the opacity checks; loosen the helper `dropLines` (:64), which also pins 2px, colour and full width | position, landing place and order |

`e2e/editable-shortcuts.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 214 | Esc in the editing of "Rename the open session" keeps Alt+E, and the popup stays open with no row for Enter or Esc | "no Enter/Esc row" | Esc cancels, popup stays open |

`e2e/ended-external-sessions.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 377 | ${triggerName} on the open ended external session, ${orderName}: the main area keeps the resumed session | the 3 `Alt+R` runs of the 3x3 matrix (medium): Alt+R calls the same handler as one of the two buttons, and all end in `openHosted` | the 6 runs of the two buttons. :236 must stay: two components register the `resume` command, and :236 proves there is only one request |

`e2e/external-session.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 127 | a call and its result form one card with its name chip and outcome, and no icon; opening it loads the full input and output once | line 152 (no svg) and line 170 (`whiteSpace`) | everything else: merge, outcomes, load once, errors |
| 227 | user bubbles show the date on earlier days and no time without one; Claude text keeps its lines and shows inline code as chips | lines 256-259 (the time sits above the text) | dates, line breaks, inline code |

`e2e/external-sessions.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 105 | a session that runs in another terminal is listed as external with its folder, first message, state and time | lines 119-122 (class, no avatar, solid border) | label, folder, state, time, group heading |

`e2e/favorite-session.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 597 | an unmarked session star is an outline that shows on entry hover only; a marked star is filled and stays shown | both svg fill checks | hidden/shown behaviour |

`e2e/favorites-filter.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 115 | "Only Favorites" with search text shows only the matching favorites, with a filled star | starFill checks | aria-pressed, filtering |

`e2e/feedback-states.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 338 | a connection closed with code ${code} shows "${message}" between the header and the terminal | header, alert and terminal boxes; the 1001 case (same message as 1011; also backend-reconnection:277) | message per close code |
| 391 | Ctrl+Shift+L moves the focus to the open entry and sends nothing; Ctrl+L still reaches the session | `kbd` count 0 | the rest |
| 568 | every folder listing shows "Loading…" under the list until it arrives | "indicator is under the list" position | progress and result |
| 746 | an error has AA contrast in the list panel and in a dialog | the light/dark `scheme` loop (run once) | the test body |
| 759 | every screen and dialog works with Tab, Enter and Esc, and the focused element is always marked | the same loop, and `expectFieldOutlined` accent colour | "field focused" |

`e2e/file-drop.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 217 | REQ-54: in the browser client a drop on the terminal inserts nothing and shows the message for 4 seconds, restarted by a new drop | bottom-centre position, pointer-events | nothing inserted, message shown, 4 s restart, no drop state |

`e2e/git-explorer.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 455 | a binary file shows its note, and after a commit of every change "Refresh" shows "No uncommitted changes" | the binary-note checks (465-466), covered by :326; the later "not binary note" check (471) can go too | commit + Refresh = clean state, list gone |
| 1235 | shows the group api, then the group web/app, with their colours; api splits staged and unstaged, web/app has no changes | the colour part of the loop (1261, 1263), covered by :1390 | groups, order, files, clean state, title/root |

`e2e/header-footer.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 173 | a hosted session at 700 px shows a one-row header and the details in the footer | vertical centring and adjacency of footer items | contents, names, one row, no overlap |
| 378 | the state, then "Subagents", "Search", "Interrupt" and "More actions" show in this order, and the buttons take the focus in this order | x order and `expectOneRow` (in :173) | Tab order |

`e2e/hosted-session.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 178 | at 1280 px a long snackbar wraps within the window minus 40 px, and the footer controls stay whole | the two exact 20 px gaps | snackbar in the window, whole controls, text |

`e2e/installed-app.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 270 | REQ-11, plan-unified_ui/REQ-16: a hosted and an external session have "Back to the List" in the first row and "Reload" in the menu, inside the screen | "same row" ≤ 4 px | 44 px, in viewport, menu, back, reload |
| 317 | REQ-14, REQ-15, REQ-16: the message comes by itself over an open dialog when the PC stops to answer, and "Try Again" brings the session back | exact full-screen box `{x:0,y:0,…}` | topmost, focus, Esc, Try Again, recovery |
| 646 | plan-unified_ui/REQ-94, REQ-95: the declared colour is the one of the top of the screen, in each theme and look, and follows a change of theme with no reload | OPTIONAL (recent feature): the pixel comparison in 6 look/theme pairs × 3 steps; one pair is enough | declared colour is opaque, follows a theme change with no reload. The mixing rule is in src/web/theme/status-bar-color.test.tsx:53–76, but this e2e is the only proof with the real CSS colours, so do not drop every comparison |
| 735 | REQ-12, REQ-14: the same phone in a browser tab has no "Reload" and no message, on the login page and after the login | `data-installed-app` attribute (installed-app.test:63) | no Reload, no message, no reach check, no lock request |

`e2e/installed-version.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 124 | REQ-13, REQ-15: the version shows as "v<installed>" right after "for Claude", with no notice | x position | text, no notice |
| 183 | REQ-13: in the desktop window the version shows and stays in the drag area | 8 px gap | drag area |

`e2e/latest-text.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 241 | a long text in a narrow list stays on two lines cut with an ellipsis, with the time visible at its end | `-webkit-line-clamp` value | cut, time visible, no overlap |

`e2e/list-cards.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 109 | keyboard focus on a project card, a file row and a commit row draws the ring inside the edge | "ring inside the edge"; the project card (shared-shapes:141) | visible ring on file and commit rows |

`e2e/list-width.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 252 | a drag follows the pointer, saves the width once at the end, and a reload shows it from the first frame | `showsAccentLine` | drag, saving, keyboard, limits |
| 360 | Tab reaches the edge with a visible focus, and the Right arrow stops at 480 px | `showsAccentLine` | drag, saving, keyboard, limits |

`e2e/navigation-shortcuts.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 267 | Alt+I with no session that needs input keeps the open session and shows a short message for a few seconds | 20 px from the edges | text, session unchanged, message goes away |

`e2e/open-session-external.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 98 | the external view shows its header and footer, a read-only notice that stays in view, and each kind of item | line 131 (no svg) and lines 132-138 (centred column width) | texts, Resume Here, read-only notice, fixed header/footer, data after the end. Its header/footer texts also overlap e2e/header-footer:246 |

`e2e/page-frame.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 282 | a waiting session shows the snackbar, and "Open" opens it and hides the snackbar | bold `b, strong` check | snackbar text and action |

`e2e/phone-screen.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 301 | REQ-41: the phone shows the list with a bottom bar of five entries, or the open session without them | bar attached to edges, y in the lower half | 5 entries, 44 px, no overlap, one view at a time, titles |
| 335 | plan-unified_ui/REQ-46, REQ-50: the header is one row of touch targets, and "More actions" holds the rest of the session | "one row" ≤ 4 px | no overlap, 44 px, fit, menu entries reachable |
| 1161 | REQ-44: "Projects", "Resume" and "Settings" open, scroll and close on the phone | equal tab tops ("one row"), menu-above-panel position | open, fit, scroll, 44 px, arrow keys, close |
| 1220 | REQ-44, plan-unified_ui/REQ-59, REQ-88: "Git changes" and "Subagents" open a sheet that keeps the focus, closes in three ways and gives the terminal no new size | sheet width and bottom `toBeCloseTo` | focus trap, three ways to close, focus return, no resize |
| 1483 | REQ-45: has the layout of the PC, with no key bar and no bottom bar | the `marks` object (data-phone-view, data-keyboard, --visible-height, viewport-fit, theme-color media). `--visible-height` and viewport-fit when inactive are in visible-height.test:96,111. I found no other test for the theme-color media on PC versus touch: keep that one field if it matters | no key bar, no message field, list beside the session, header buttons |

`e2e/plan-usage.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 145 | shows each limit with its percentage as a number and a bar, and its reset as a time remaining and a date | bar width ratio (PlanLimitRow.test.tsx:23) | figures and reset texts |
| 401 | the button, the panel, the bars and the levels are readable in the ${theme} theme | panel luminance limits; optionally the track ratios | text contrast |

`e2e/popover-transitions.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 260 | "Open" on the snackbar while it slides in opens the session, and the snackbar slides down while it fades out | `expectRiseIn` / `expectRiseOut` keyframes | click during the enter effect opens the session; notice closes at once; aria-hidden; pointer goes through |
| 325 | the newer-version notice slides up with a fade, closes at once and slides down while it fades out | `expectRiseIn` / `expectRiseOut` keyframes | click during the enter effect opens the session; notice closes at once; aria-hidden; pointer goes through |

`e2e/popup-mark.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 214 | marks and unmarks a row from the popup: the star flips at once, the popup stays open and nothing is resumed | `starFill` | mark saved, name changes |
| 347 | a failed request shows "Could not change the favorite mark." under the row and keeps the empty star | y position of error vs card | error shown, mark unchanged |

`e2e/project-menu.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 108 | "New session" in the menu asks for the name, gives the focus back on "Cancel", and starts the named session in that folder | the menu position checks (:113-117) | entries, focus and start stay |
| 134 | "Resume a session" opens the Resume window centred, with an empty search and every session, and gives the focus back | the two "centred" checks (:145-149) | fresh state and focus stay |
| 205 | the star is before "⋯", and the menu, the name prompt and Resume are sheets from the bottom | sheet width and bottom edge (:211-212) | nothing cut (`y >= 0`), star visible and beside "⋯", the tap flow |

`e2e/project-path.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 208 | a long path stays on one line with an ellipsis and its last folders visible; the tooltip and the section name are the full path | `textOverflow` = ellipsis | last folder visible, full path in the title |

`e2e/project-row.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 136 | a row with a long path shows no "New session" label and no path tooltip, and the star and "⋯" cover no text of it | label and title absence | nothing covered stays |
| 168 | an unmarked star is a hidden outline that shows on row hover; a marked star is always shown, filled | `starFilled` and "hidden = 0" | visible on hover, marked always visible |
| 218 | with reduced motion the star fills with no animation | `starFilled` | reduced motion stays |
| 230 | Tab goes row, star, "⋯"; the star shows on focus with the ring on a row that is not hovered | `starFilled` and "other rows stay hidden" | order, visibility on focus, ring |

`e2e/project-search.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 120 | with 300 projects, Tab to "Search projects" and "vexel" filter the rows at each letter, by the next frame | placeholder and field/row boxes (:133, :136-138) | keyboard, filter, speed, no request |

`e2e/release-changelogs.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 265 | REQ-12: a long changelog scrolls inside the notice, and the title and both actions stay visible and work | 320 px width, exact margins | fits, scrolls, actions work |

`e2e/remembered-theme.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 76 | a saved value ${JSON.stringify(value)} counts as no choice: the client starts Dark Blue | 6 bad values down to 1 or 2 (theme/theme-store.test covers validation) | the head script rejects a bad value |

`e2e/remote-access-settings.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 124 | REQ-1, REQ-2, REQ-3, REQ-6, REQ-7, REQ-8, REQ-11, REQ-15: the user saves the values, turns remote access on, finds it on after a restart and turns it off | exact tab list (SettingsDialog.test:59) and heading | full save/on/restart/off flow |
| 239 | REQ-20, REQ-21, REQ-22, REQ-24: the user saves the certificate once, and a client that trusts only it opens each address | the two full instruction texts (RemoteAccessSection.test:381) | certificate download, strict TLS client |

`e2e/remote-notification-section.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 77 | REQ-1..REQ-8, REQ-11, REQ-13: the user sets the topic URL and the token and turns the remote switch on, at once and with no reload | tab list, heading, placeholder, `boundingBox` y order | set, save, no reload, sound switch independent |

`e2e/remote-router-port.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 189 | REQ-54, REQ-55: two phones log in through two router ports at once, get live updates and write to a session | "public port" field absent, port help text | two ports, live updates, input |

`e2e/running-tool.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 147 | several tools show the last one with "+2", a long multi-line command on one cut line | the `whiteSpace` value | text, real cut, "+2" visible inside the entry |

`e2e/session-entries.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 245 | working, external, ended and open entries show their state and time, and only the hosted working one a moving bar | the measurement of the sliding bar (lines 283-289) | states, times, which entry has a bar |
| 352 | a long folder name and a long label are cut on one line with an ellipsis, with the full path and label as tooltip | textOverflow/whiteSpace values | cut, full tooltip, inside the entry |

`e2e/session-switch-transitions.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 205 | A fades out while B fades in; neither terminal resizes during the fade and B shows its text at the size of the main area | opacity curve in `expectCrossFade` | contents, connections, resizes, final view |
| 490 | the terminal of A fades out while the conversation fades in, and only the conversation stays | same opacity curve | contents, final view |

`e2e/settings-layout.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 127 | REQ-55, REQ-56: at ${viewport.width} × ${viewport.height} the popup fits, keeps its size and only the right part scrolls | same size between menus | fits, last row and close reachable |

`e2e/settings-popup.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 297 | the top bar has no theme or look switch, and Alt+A still switches the theme | absence of the old switches | Alt+A. With that trim it repeats e2e/session-action-shortcuts.spec.ts:344, so it could be removed instead |

`e2e/shared-shapes.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 141 | ${theme}: every control of the page reached with Tab shows a focus ring that nothing cuts | repeat per theme (ring geometry does not depend on it; contrast is in unified-look:46) | one theme |
| 152 | ${theme}: every control of the Settings popup reached with Tab shows a focus ring that nothing cuts | repeat per theme (ring geometry does not depend on it; contrast is in unified-look:46) | one theme |

`e2e/shortcuts-section.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 195 | with the tooltip "Settings (Alt+S)" shown, Alt+S opens the popup on the "Shortcuts" menu, after "Appearance", with every shortcut by area | full row tables (ShortcutsSection.test.tsx:108, :378), menu list | tooltip on hover, Alt+S opens "Shortcuts", list shown |

`e2e/stall-signal.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 163 | a silent hosted session shows the tool its subagent runs, with a clock icon, and the time counts up | the svg count | text and counting |
| 197 | a long signal in a narrow list stays on one line, cut with an ellipsis | the CSS `wrap` / `overflow` values | one-line cut, tooltip, inside the entry |

`e2e/terminal-search.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 441 | REQ-22, REQ-31: matches and the current match are distinct and readable on the terminal panel in the ${theme} theme | exact `1px ${currentBorder}` and `text == termFg` | 3:1 and 4.5:1 ratios |

`e2e/theme-change-transitions.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 167 | choosing Light from Dark Blue dissolves the whole page, and the terminal is already in the new colours in the new picture | view-transition pseudo-element names | one dissolve, terminal already in the new colours, choice saved |

`e2e/tokens-consumed.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 115 | the footer shows the tokens of the session, subagent included, with the four parts on hover and focus | lines 134-146 (aria-describedby, popover position, focus/blur): repeated by header-footer.spec.ts:216 | the 24k total with subagent, no tokens in the list entry, the four summed parts on hover, the live update to 25k |

`e2e/turn-panel.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 427 | slides in from the right edge, and while it slides out it is no longer exposed and takes no pointer input | the frame-by-frame slide | while leaving: aria-hidden and no pointer input |

`e2e/update-check.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 233 | REQ-50, REQ-52: nothing shows at launch and the check shows the error | launch part (newer-version-notice.spec.ts:231) | check error |

`e2e/visual-language.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 92 | with no internet connection the page and a session load their font and icons from the client only | exact font family names | no external request; fonts served by the client |
| 138 | each bundled font and icon set is recorded with its source, version and an existing licence file | hard-coded file list and licence text regexes | generic check that every shipped font or icon has its licence |

`e2e/window-buttons.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 139 | the green button is "Restore" with another symbol while the window is maximized, and follows each change | the `shownSymbol` comparison | name, state changes and action |
| 435 | the green button is "Restore" when the window is maximized at load and follows each change | the `shownSymbol` comparison | name and state changes on the startup page |

`e2e/windows-look.spec.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 175 | choosing "Windows 11" shows the Windows 11 look at once without a reload and saves it; choosing "macOS" brings back the current look | the "Segoe UI" check (line 190) | choice, mark, saved value, no reload |
| 357 | the glyphs show without the pointer, and "Maximize" becomes "Restore" with another glyph while the window is maximized | the glyph markup comparison (lines 364, 368) | glyphs visible without hover, name follows the state |
| 434 | ${look} look at ${width} px: the logo and the brand are a drag area, the window buttons are not | the exact 46 px width (line 454) | drag and no-drag areas, buttons end inside the window, brand visible and not covered |

`src/desktop/attention-icon.test.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 9 | is a 256 × 256 RGBA PNG that differs from the AppIcon PNG | signature, size, bit depth and colour type (lines 11-14) | the two icons differ, so the waiting state is visible |

`src/desktop/menu-bar-icon.test.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 136 | $attention differs from $normal only on the top right corner | the "outside the corner" check | the attention image differs from the normal one. A plain buffer comparison is enough, so the ~50-line PNG decoder can go |

`src/server/activity/turn-model-steps.test.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 46 | starts with turn number 0 and no step | the `steps()` assertion | `turnNumber()` |
| 114 | drops the steps at a new turn, and a result of a call of the earlier turn changes no step | the `steps()` assertions | `turnNumber()` |
| 124 | keeps the steps on an interrupt marker or a task notification | the `steps()` assertions | `turnNumber()` |

`src/server/git/repository-route.test.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 102 | looks up the normalized path: no trailing slash, no . or .. | the recording runner and the `folders.every(...)` check | the answer has root = repo and path "." |

`src/server/main.test.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 205 | the CLI runs in the project folder with only a hooks settings file, and the server environment | temp-folder path and filename regex | cwd, `--settings`, only the `hooks` key, environment |
| 317 | the CLI keeps its standard session handling: only the hooks settings, closing the page does not stop it, /exit ends it | `settingsArgs` checks (already at :205) | closing the page does not stop it, /exit ends it |
| 467 | the hook route accepts a hook event, and rejects an unknown session or an invalid event | the 404 and 400 parts (sessions/hook-event-route:61,68) | accepted event changes the state |

`src/server/remote/remote-listener.test.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 69 | refuses %s %.40s with 403 and no data | reduce 18 rows to about 3: one GET, one PUT, `/%zz` | listener refuses by default; malformed address |

`src/server/sessions/usage-monitor.test.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 568 | reads the main transcript, then the subagent files by name, each line once | line 578 (exact order of the reader calls) and "then … by name" from the title | totals, start at 0, each byte read once |

`src/web/NavigationRail.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 46 | shows no logo and the buttons "New Claude Code Session", "Sessions", "Projects", "Resume" and "Settings", in this order | "no logo" | buttons and order |
| 68 | shows "Settings" as a rail button with aria-haspopup="dialog" and never aria-current | aria-haspopup (SettingsButton.test.tsx:15) | never aria-current |

`src/web/PlanUsageButton.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 33 | is one button named "Plan Usage" with the tooltip "Plan Usage" and the gauge icon | icon markup | name, tooltip |

`src/web/ShortMessageToast.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 11 | shows a decorative dot before the text in a status box | dot | role=status, text |

`src/web/activity/ElapsedTime.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 26 | shows a <time> with dateTime = since and the short duration since it | the `extra` class check | dateTime and text |

`src/web/activity/SubagentConversation.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 49 | shows no type chip for a subagent with no type, and follows its state | the `.mono-chip` selector | the state text |
| 60 | shows no state pill once the subagent left the list, and keeps its type and description | the `.status-pill` selector (the three text checks prove it) | texts, Back, same socket |

`src/web/activity/TurnPanel.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 96 | shows only the title in the header, and the tree of the running subagents | the header structure check and the loop over old turn texts | title and tree |

`src/web/activity/TurnTreeView.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 150 | says "No subagents running." for a tree with no group | the `area-state-*` classes | the message |

`src/web/dialogs/Dialog.motion.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 74 | is modal and not marked as leaving while open | `is-leaving` class | aria-modal |
| 82 | marks the leaving dialog, drops aria-modal and hides it from assistive technologies | `is-leaving` class | aria-modal, aria-hidden |
| 140 | is a modal open dialog again when reopened during its exit | `is-leaving` class | aria and focus |

`src/web/dialogs/Dialog.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 42 | has an X icon button named "Close (Esc)" after the title, with no "[Esc]" text | class, icon markup, order, "[Esc]" | name, type="button" |
| 114 | tone warning → alertdialog with a .button-danger primary action | `button-danger` class | alertdialog role, primary action |
| 141 | without a primary action shows the close button only, with no footer | `modal-actions` class | only the close button |

`src/web/feedback/AreaState.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 36 | starts with a decorative tile | order | aria-hidden |

`src/web/feedback/ProgressIndicator.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 42 | is the loader icon alone, hidden from screen readers, with no text and no role | icon markup | hidden, no text, no role |

`src/web/folders/FolderChooser.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 13 | is the dialog "New Claude Code Session" with its description and no icon before the title | the `<svg` check | title and description stay |
| 22 | has the field "Working Directory Path" with its label above the input and no icon, and the buttons "Cancel" and "Start Session" | `<svg` and label-before-input order | label and buttons stay |

`src/web/folders/ProjectFavoriteButton.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 46 | is named "Mark as Favorite", with the same tooltip and an outline star, when the project is not marked | every `svg` / `icon-filled` check | names stay |
| 54 | is named "Remove Favorite", with the same tooltip and a filled star, when the project is marked | every `svg` / `icon-filled` check | names stay |
| 88 | 204 shows no error and does not change the mark by itself | every `svg` / `icon-filled` check | no error and title stay |
| 99 | follows the favorite prop | every `svg` / `icon-filled` check | title stays |
| 123 | shows "Could not change the favorite mark." after %s | every `svg` / `icon-filled` check | error stays |

`src/web/folders/ProjectList.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 93 | shows the empty state "No projects yet" with the folder icon when there is no project | FolderIcon HTML | text and no rows stay |
| 564 | keeps the store order in the filtered list, the favorite first | `icon-filled` | order stays |
| 575 | shows the empty state No projects match "<text>" with the folder icon, and keeps the search bar | FolderIcon HTML | text, field and clear button stay |

`src/web/git/ChangesTab.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 350 | heads each group with the repository name, its root as tooltip, and the colour of its position | the `innerHTML` colour checks (357-359) | name and root tooltip; same colour across views is in src/web/git/GitExplorerPanel.test.tsx:561 |

`src/web/git/GitExplorerButton.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 48 | shows the "Git Explorer" icon button with its tooltip for %s | the `<path>` icon-shape check (57) | button present, name, tooltip |

`src/web/git/GitExplorerPanel.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 919 | when closed it stays while it slides out, marked leaving and hidden from assistive technologies, then goes | the `is-leaving` class check (925) | stays, aria-hidden, then removed |
| 931 | reopened during its exit it is a panel that is not leaving | the `is-leaving` class check (938) | one panel, not aria-hidden |

`src/web/git/HistoryTab.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 374 | draws a line from a merge to each of its parents, the second parent in a lane to the right | `f.y - m.y toBe(ROW)`, an exact 28px (380) | order, lanes, joins; row alignment is e2e :917 |
| 471 | shows the commits in the given order, each with the name and colour mark of its repository, the root as tooltip | the `colored` check (482-483) | order, name, tooltip |

`src/web/git/history-merge.test.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 133 | is pure: the same input gives the same output and the input is left untouched | "same input = same output" (136), but still call `mergeHistories(input)` | input not mutated |

`src/web/history/ResumeDialog-favorite.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 135 | marks the row at once after a 2xx, then unmarks it on the next press | `classList.contains('marked')` (:140) | names and descriptions stay |

`src/web/icons/Icons.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 219 | StarIcon draws one star outline, and fills it with currentColor when filled | shape | filled differs from outline |
| 229 | SparkIcon is one decorative inline svg with the class "spark", filled with currentColor, with the star of the board | class, shape, paint | aria-hidden, not focusable, no external resource |
| 303 | %s is one decorative inline svg on an 8 × 8 grid, with the class "dot-glyph" and not "icon" | class, viewBox | aria-hidden, not focusable |
| 315 | %s paints only with currentColor and references no external resource | currentColor | no external resource |

`src/web/motion/list-cascade.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 114 | plays the cascade on the first render with keys defined, after renders with undefined keys | exact 40 ms | the cascade plays then |

`src/web/needs-input-chime.test.ts`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 34 | lasts at most 2 seconds | about 0.7 s | at most 2 s |

`src/web/sessions/Avatar.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 55 | shows the initials of the folder | the no-svg check | the initials |

`src/web/sessions/FavoriteButton.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 51 | is named "Mark as Favorite", with the same tooltip and an outline star, when not marked | svg fill | name, tooltip, state |
| 59 | is named "Remove Favorite", with the same tooltip and a filled star, when marked | svg fill | name, tooltip, state |
| 122 | %i shows no error and does not change the mark by itself | class `marked` | no error, name unchanged |

`src/web/sessions/RelativeTime.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 57 | renders a time element with dateTime and the class given | the class | time element, dateTime, text |

`src/web/sessions/SessionList-favorite.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 53 | shows a marked "Remove Favorite" star on a marked %s | class `marked` | the button by name |
| 68 | keeps the same order and groups of the entries with and without the mark | class-based heading markup | order and headings by text |

`src/web/sessions/SessionList-latest-text.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 115 | renders a long text whole, with the time after it | own-element checks | whole text, time |

`src/web/sessions/SessionList-running-tool.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 67 | shows "+N" after the tool when other tools run, and nothing when none does | "in its own element" | "+N" shown or absent |

`src/web/sessions/SessionList-stall-signal.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 65 | shows the clock icon and the text of the signal on an entry silent for 8 minutes | icon check | the text |

`src/web/sessions/SessionList-usage.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 57 | shows the percentage on the metrics line below the label of the needs-input card | position checks | percentage shown, no time |

`src/web/sessions/SessionList.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 135 | shows the StateDot and the inline StateBadge of the session state in each entry row | dot/badge markup | state name per entry |
| 155 | shows the progress bar under the label of a hosted working entry only | bar position | which entries have a bar |
| 173 | shows a hosted needs-input session with its state, "Permission for <b>tool</b> · <time>" and "Reply" | the `<b>` check | state, text, time, "Reply" |
| 199 | shows an external needs-input entry under "Needs Input" as a row with the amber dot, the chip "External" and no "Reply" | dot check | group, chip, no "Reply" |
| 214 | shows "Permission for <b>tool</b>" in place of the label of an external needs-input entry with a known tool | `<b>` markup | the text |
| 221 | shows a working or idle external entry in its group, with its status dot and no "External" chip | dot check | group, no chip |

`src/web/sessions/StateBadge.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 18 | %s inline shows the name "%s" and no dot | variant equality, aria-hidden count, no-svg | the name |
| 27 | %s as chip shows a decorative dot, then the name "%s" | dot-first, no-svg | the name |
| 38 | %s as dot is the decorative StateDot with no text | markup equality with StateDot | aria-hidden, no text |

`src/web/settings/RemoteNotificationSection.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 295 | a press asks for one test; until the answer the button is disabled, busy, with a spinner and the same name | the two `.spinner` class checks | one request, disabled, aria-busy, name |
| 314 | shows "${SENT}" as a status under the button after a successful send | the `follows` position check | status text, no alert |
| 326 | shows the reason of a failed send as an error under the button | the `follows` position check | alert text, no status |

`src/web/settings/SettingsDialog.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 33 | is a modal dialog titled "Settings" with the class settings-dialog and not shortcuts-panel | classes | modal, title |
| 43 | has no "Save", "Cancel" or "Close" text button and no footer, only the close button of the header | `.modal-actions` | buttons |

`src/web/settings/ShortcutsSection.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 300 | asks for a confirmation on "Restore All": "Cancel" changes nothing, "Restore All" puts every row back | `button-attn` class | the whole flow |

`src/web/settings/TerminateProcessDialog.test.tsx`

| Line | Test | Checks to drop | What stays |
|------|------|------|------|
| 44 | is a rose warning dialog titled "Terminate the Process?" with "Cancel" focused and the primary "Terminate" | `button-danger`, but still assert that "Terminate" exists | title and focus stay |
