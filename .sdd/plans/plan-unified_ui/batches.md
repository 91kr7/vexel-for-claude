---
slug: unified_ui
date: 2026-12-26
status: validated
---

# Batches — One interface for desktop and phone

Requirements → `requirements.md`. Execution order: look-and-settings → navigation → open-session → phone-writing → git-and-subagents → session-list → projects-and-start → phone-app → one-place-to-write. The last two are the fix of 2026-12-26.

| Batch | Feature | REQ closed | Depends | Status | Human acceptance |
|-------|---------|------------|---------|--------|------------------|
| [look-and-settings](batches/batch-look-and-settings.md) | Themes, shared style, windows and Settings (foundation) | REQ-1, REQ-2, REQ-3, REQ-4, REQ-5, REQ-7, REQ-20, REQ-21, REQ-82, REQ-83, REQ-85 | — | certified | The user changes theme in the new Settings window |
| [navigation](batches/batch-navigation.md) | Structure and navigation | REQ-8, REQ-9, REQ-10, REQ-11, REQ-12, REQ-13, REQ-14, REQ-15, REQ-17, REQ-86 | look-and-settings | certified | The user moves between the lists with a session open |
| [open-session](batches/batch-open-session.md) | Open session | REQ-16, REQ-45, REQ-46, REQ-47, REQ-48, REQ-49, REQ-50, REQ-51, REQ-52, REQ-53, REQ-54, REQ-55, REQ-56 | navigation | certified | The user terminates a session from the "⋯" menu |
| [phone-writing](batches/batch-phone-writing.md) | Writing from the phone | REQ-66, REQ-67, REQ-68, REQ-69, REQ-70, REQ-71, REQ-72, REQ-73, REQ-74, REQ-75, REQ-76 | open-session | certified | The user refuses a permission and tells Claude what to do |
| [git-and-subagents](batches/batch-git-and-subagents.md) | Git and Subagents | REQ-57, REQ-58, REQ-59, REQ-60, REQ-61, REQ-62, REQ-63, REQ-64, REQ-65 | open-session, phone-writing | certified | The user reads the Git changes beside the terminal |
| [session-list](batches/batch-session-list.md) | Session list | REQ-22, REQ-23, REQ-24, REQ-25, REQ-26, REQ-27, REQ-28, REQ-30, REQ-31, REQ-32, REQ-33, REQ-34, REQ-35 | navigation, open-session | certified | The user finds the session that needs input and replies |
| [projects-and-start](batches/batch-projects-and-start.md) | Projects, New session and Resume | REQ-6, REQ-18, REQ-19, REQ-37, REQ-38, REQ-39, REQ-40, REQ-41, REQ-42, REQ-43, REQ-44, REQ-77, REQ-78, REQ-79, REQ-80, REQ-81, REQ-87, REQ-88, REQ-89, REQ-90, REQ-91, REQ-92, REQ-93 | open-session, session-list | certified | The user starts a session from a project |
| [phone-app](batches/batch-phone-app.md) | Fix of the phone application | REQ-13, REQ-16, REQ-17, REQ-46, REQ-63, REQ-94, REQ-95, REQ-96, REQ-97, REQ-98, REQ-99, REQ-104 | projects-and-start | certified | The user stops Claude from the "⋯" menu |
| [one-place-to-write](batches/batch-one-place-to-write.md) | Fix of the writing from the phone | REQ-74, REQ-75, REQ-100, REQ-101, REQ-102, REQ-103 | phone-app | implemented | The user taps the terminal and writes a message |

## Assumptions and decisions

The human decisions on the behaviour and on the scope are in `requirements.md`. The points below are planner decisions.

- **Seven batches.** Settings joins the foundation. It is the first window in the new frame, and it holds the theme choice. The project list joins the New session and Resume windows, because its row and its menu open them.
- **Foundation.** Batch look-and-settings is the only enabling batch. It still closes REQs that the user can see.
- **Riskiest part.** Writing from the phone needs only the new open session. So it is fourth, not last.
- **Windows 11 look (REQ-3).** It takes the colours of the mock, as Dark Blue already does there. Its own greys and blues go. Reason: the spec lists its font, corners and window buttons, not its colours. Accepted by the gatekeeper on 2026-12-26.
- **Subagents.** The button and the phone strip have no number (gatekeeper, 2026-12-26). INT-1 of batch git-and-subagents served only that number, so its id is not used.
- **Server.** Only batch phone-writing changes it. Every other batch changes the page and its styles.
- **Open request.** Claude Code events open it. An input that can answer, checked on the screen of the session, closes it. The server decides whether a message can go. Details → batch phone-writing.
- **State rules.** The rules that give "Needs input", "Running" and "Idle" do not change. So notifications do not change.
- **Tests.** Each batch lists what changes in the tests by design: place, size, colour, text of the mock. The e2e file names there come from the file names only, not from reading the tests. A failing test on any other behaviour is a regression.
- **Electron.** No batch runs the Electron group. Specs that need a change are updated, and only the human runs them.
- **Source read.** The planner opened no source code: indexes and specs were enough.

For the fix of 2026-12-26:

- **Two batches.** One for the phone application, one for the writing. The first one also settles the focus after "Interrupt" and after the search, which the second one needs.
- **Certified batches.** Their files do not change. Where they contradict the new wording of a REQ, the fix batches hold.
- **Server.** Batch phone-app changes the manifest and the login page. Batch one-place-to-write changes the sessions area. This completes the point "Server" above.
- **Added after the trial on the phone.** "Subagents" in the "⋯" menu and the key "Send now" are INT-12 to INT-15 of batch phone-app. The phone strip named in the point "Subagents" above goes.
- **Source read.** One search for the zoom rules and the viewport tag in `src`, and one for the uses of the strip in `src/web` and `e2e`. No file was opened.

## Risks

- The specs do not say how Claude Code treats a pasted message, a refused permission or two requests in a row. Batch phone-writing asks the developer to try them first.
- Batch look-and-settings touches many styles. Until the last batch, some screens have the new colours with the old layout.
- The final check of the phone interface needs the human's real phone.
- Fix: a wrong detection of a panel sends the writing to the wrong place. Batch one-place-to-write tries the real Claude Code first.
- Fix: the tests cannot prove the status bar colour, the rotation lock and the on-screen keyboard of a real Android phone.
- Fix: "Send now" depends on the version of Claude Code and on its key bindings. The limits are in the risks of the spec.

## Departures

None.

## Coverage check

- Every REQ in use closes in exactly one batch, except the seven that the fix closes again (below). The table and the `closed_req` of each batch file carry the same list. REQ-29, REQ-36 and REQ-84 are not used.
- Every REQ is served by at least one INT, in the `REQ` column of the batch that closes it.
- Every INT serves at least one REQ. There is no INT without a REQ.
- REQs completed across several batches:

| REQ | Work in | Closes in |
|-----|---------|-----------|
| REQ-6 | every batch, for its own screens | projects-and-start |
| REQ-16 | navigation (top bar), open-session (phone header) | open-session |
| REQ-18, REQ-19 | look-and-settings (windows, plan usage), open-session ("⋯" of a session), projects-and-start ("⋯" of a project, New session, Resume) | projects-and-start |
| REQ-87 to REQ-93 | every batch, for its own screens | projects-and-start, with one check over all screens |

- REQs that the fix changed and closes again. The new wording is valid only after the second batch:

| REQ | Closed before in | Closes again in |
|-----|------------------|-----------------|
| REQ-13, REQ-17 | navigation | phone-app |
| REQ-16, REQ-46 | open-session | phone-app |
| REQ-63 | git-and-subagents | phone-app, INT-12 to INT-14 |
| REQ-74, REQ-75 | phone-writing | one-place-to-write |

- New REQs, and the INTs that serve them:

| REQ | Batch | INT |
|-----|-------|-----|
| REQ-94 | phone-app | INT-1, INT-2, INT-3, INT-4, INT-6 |
| REQ-95 | phone-app | INT-1, INT-2, INT-6 |
| REQ-96 | phone-app | INT-4, INT-5, INT-6 |
| REQ-97 | phone-app | INT-2, INT-3, INT-7 |
| REQ-98, REQ-99 | phone-app | INT-9, INT-10 |
| REQ-104 | phone-app | INT-15 |
| REQ-100 | one-place-to-write | INT-7, INT-8, INT-9 |
| REQ-101 | one-place-to-write | INT-1, INT-2, INT-3, INT-5, INT-8, INT-9 |
| REQ-102, REQ-103 | one-place-to-write | INT-9 |

- REQ-71 and REQ-91 keep their wording and stay closed. The fix touches their points, so its batches check them again.
- REQ-50 closes in open-session with today's Git panel. Batch git-and-subagents turns that panel into a sheet.
