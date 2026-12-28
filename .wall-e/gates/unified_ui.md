# Gates — unified_ui

| Date | Phase | Gate | Verdict | Reason |
|------|-------|------|---------|--------|
| 2026-12-26 | analysis | input of the analyst | decided | The mock goes to every agent: it is part of the request |
| 2026-12-26 | analysis | uncommitted changes when opening the branch | decided | Only `.wall-e/tech-debt.md`, already known to the human: left as it is, never committed |
| 2026-12-26 | analysis | plan usage | human decision | Button only, as today |
| 2026-12-26 | analysis | windows and menus | human decision | Today's glass on the shapes of the mock |
| 2026-12-26 | analysis | click on a project | human decision | Asks for the name first, as today |
| 2026-12-26 | analysis | phone in landscape | human decision | The PC interface, as today |
| 2026-12-26 | analysis | question analyst, type and reference | decided | Evolution of `ui_restyle.md` |
| 2026-12-26 | analysis | mock against earlier behaviour | decided | The mock gives look and layout, today's behaviour stays. Source: the four human decisions |
| 2026-12-26 | analysis | rename, terminate, name in the project menu | decided | Pencil stays, today's confirmation dialog stays, the menu asks for the name. Same rule |
| 2026-12-26 | analysis | "Enter" in the phone key row | decided | Added: a menu reached with the arrows needs a confirmation |
| 2026-12-26 | analysis | G1 analysis | sent back | The phone interface must need touch too, as in `plan-remote_access` |
| 2026-12-26 | analysis | G1 analysis | pass | 211 lines, class broad |
| 2026-12-26 | plan | question planner, terminate | decided | The menu always confirms, as the human was told; the shortcut keeps today's rule |
| 2026-12-26 | plan | question planner, message during a request | decided | Held in the field while a request is open; any answer ends the hold; waiting for a message is not a request |
| 2026-12-26 | plan | assumptions of `requirements.md` | decided | Accepted: "Log out" in Appearance, Reload in the "⋯" menu, no needs-input pill, small rename window |
| 2026-12-26 | plan | G2 requirements | pass | 93 REQs, each traced to the analysis; REQ-36 is needed by the filters |
| 2026-12-26 | plan | behaviour in the mock | human decision | A change of behaviour of an existing function in the mock is ignored: the mock was drawn from screenshots |
| 2026-12-26 | plan | G2 requirements | sent back | REQ-16, 28 to 30, 35, 36, 43, 49, 51, 58, 62, 64, 77, 78, 85, 86 changed today's behaviour. The earlier answer on terminate is withdrawn. New functions stay: phone field and keys, filters |
| 2026-12-26 | plan | new functions | human decision | Only two groups stay: writing from the phone (field, keys 1, 2, 3, Tab, Enter) and the filters (sessions, "Favorites" on projects). Everything else is graphics only |
| 2026-12-26 | plan | G2 requirements, corrected | pass | Aligned with the two human decisions |
| 2026-12-26 | plan | question planner, Windows 11 look | decided | It takes the colours of the mock and keeps its font, corners and window buttons, as the analysis says |
| 2026-12-26 | plan | question planner, number of running subagents | decided | Dropped: not among the two groups of new functions that the human kept |
| 2026-12-26 | plan | rename window, "Resume session" button | decided | Accepted: another place for an existing function, with the same rules |
| 2026-12-26 | plan | G3 coverage | sent back | Only for the number of subagents: REQ-62, REQ-63, INT-1 of git-and-subagents |
| 2026-12-26 | plan | G3 coverage | pass | 7 batches, 90 REQs |
| 2026-12-26 | dev | question developer, start page and window background of the desktop app | decided | New colours in this batch, colours only: REQ-7 covers loading states |
| 2026-12-26 | dev | divergences of look-and-settings | decided | Accepted: token names, no icons and check mark on the theme cards, section titles and actions of Settings kept |
| 2026-12-26 | dev | G4 look-and-settings | sent back | REQ-87: the Light accent as text is under 4.5:1 on the hover surface and on the window glass |
| 2026-12-26 | dev | question developer, contrast over a solid black block | decided | Accepted: no Vexel surface in Light is that dark; the alternatives break REQ-4 or the colours of the mock |
| 2026-12-26 | dev | G4 look-and-settings | pass | Build green, result compared with the mock on screenshots |
| 2026-12-26 | dev | question tester, the e2e suite writes `dist/web` | decided | Tests run in a temporary copy of the repository: the human's Vexel serves the real `dist/web` |
| 2026-12-26 | dev | tests on details of the look | human decision | Superfluous tests are removed, not rewritten. Rule: `tests-worth-writing` in the knowledge base |
| 2026-12-26 | dev | question tester, primary button on hover | decided | The hover colour gets darker; the 4.5:1 rule stays (REQ-87) |
| 2026-12-26 | dev | removal of superfluous tests, look-and-settings | pass | 177 removed. Checked by title: saved theme, dialogs, empty and lost-server states, search, focus and contrast are still covered. Added back: contrast of the desktop start page |
| 2026-12-26 | dev | G5 look-and-settings | sent back | 3 defects in the code: focus lost in Settings, last folder hidden in a low New Session window, hover contrast |
| 2026-12-26 | dev | G4 look-and-settings, fixes | pass | Three defects fixed, build green |
| 2026-12-26 | dev | G5 look-and-settings | pass | Unit 595/0, e2e 266 passed and 1 out-of-date test corrected, then 11/0. One surviving test had lost its checks in the removals: restored. The 345 changed tests were scanned for others |
| 2026-12-26 | dev | question developer, session header at 667-740px in landscape | decided | Waits for batch open-session, which rebuilds the header; to be checked there |
| 2026-12-26 | dev | G4 navigation | pass | Build green, 28 pictures compared with the mock. Extra files accepted: height of the bar on the desktop start page, reload icon, notices |
| 2026-12-26 | dev | question tester, last row lost in a terminal of 10 rows | decided | To be fixed in batch open-session: REQ-92, and the new layout makes it easier to reach on a phone in landscape. The weakened test goes back to `READY` there |
| 2026-12-26 | dev | question tester, colour behind the Windows buttons | decided | Small fix in batch open-session: the row takes the background of the bar, as its spec says |
| 2026-12-26 | dev | removal of superfluous tests, navigation | pass | 54 e2e removed, read by title; the five files edited by script read in full or by diff; no test without checks |
| 2026-12-26 | dev | G5 navigation | pass | Unit 110 and 1092 passed; e2e green after the edits, in several runs. The closing run repeats everything at once |
| 2026-12-26 | dev | question developer, snapshot made at the size of the viewer (server change) | decided | Not in this plan: the human limited it to graphics and two groups of functions. Older defect, to be proposed to the human in the final report |
| 2026-12-26 | dev | divergences of open-session | decided | Accepted: "Subagents" in the phone menu until its batch, used context in the tooltip, items hidden by width in narrow windows |
| 2026-12-26 | dev | G4 open-session | pass | Build green, pictures compared with the mock, lost last row fixed on the client, header whole at 667px |
| 2026-12-26 | dev | search from `/` by a tester | human decision | Personal folders are off limits: rule `no-personal-folders` in the knowledge base |
| 2026-12-26 | dev | removal of superfluous tests, open-session | pass | Read by title; no test without checks |
| 2026-12-26 | dev | G5 open-session | sent back | The terminal search lost its current match at a resize |
| 2026-12-26 | dev | G4 open-session, fix | pass | Current match kept at every resize, build green |
| 2026-12-26 | dev | G5 open-session | pass | Search at a resize: 20 of 20; the wrong selection left in a rare case is fixed, 11 of 11 unit. Batch: unit 702, e2e of the 38 specs green after the edits |
| 2026-12-26 | dev | question developer, trust question of Claude Code | decided | Not accepted: it would write in the human's configuration. Trials in an empty subfolder of this repository, already trusted |
| 2026-12-26 | dev | question developer, tap on 1, 2, 3 as they appear | decided | Taps ignored for 500 ms: a tap aimed at another key must not accept a permission |
| 2026-12-26 | dev | G4 phone-writing | sent back | The rules are not proven on the real Claude Code |
| 2026-12-26 | dev | trials with the real Claude Code | pass | Six points run, two in part. In one trial a digit was pressed without reading the list: it chose "switch to auto mode", the harmless command ran, the session was ended, nothing was saved |
| 2026-12-26 | dev | question developer, "No" is not always 3 | decided | One key for each option on the screen (REQ-67, REQ-68 corrected). To be told to the human: with four options, 3 switches to auto mode |
| 2026-12-26 | dev | behaviours of the numbered keys | decided | Accepted: keys 1, 2, 3 without the screen check when no option could be read; a refused tap shows nothing; 500 ms also after an answer |
| 2026-12-26 | dev | G4 phone-writing | pass | Build green; options read right on the 16 recorded permissions; 20 requests opened and closed in the replay |
| 2026-12-26 | dev | G5 phone-writing | pass | 120 new tests, no defect. Accidental acceptance proven impossible on both routes in the tests; two test faults corrected |
| 2026-12-26 | dev | question developer, strip with the keyboard open | decided | Hidden: the terminal needs the rows. It comes back when the keyboard closes |
| 2026-12-26 | dev | question developer, "Show" in the strip | decided | Added: look of the mock |
| 2026-12-26 | dev | divergences of git-and-subagents | decided | Accepted: smallest width of the panel, repository name as title, no line numbers in the diff (`plan-git_graph/REQ-2`) |
| 2026-12-26 | dev | G4 git-and-subagents | pass | Vite build green; the type check has two errors in `SessionMenu.test.tsx` only, on a removed menu entry: first task of the tester. Pictures compared with the mock |
| 2026-12-26 | dev | question tester, diff after the list in windows up to 420px high | decided | Accepted: one shared scroll leaves both usable; the user scrolls to the diff |
| 2026-12-26 | dev | G5 git-and-subagents | pass | No defect. Unit 726, e2e 187 and 74 passed after the edits by design; type check green again; 2 tests on the look removed |
| 2026-12-26 | dev | question developer, capital letters of states and groups | decided | "Needs Input" and "In Other Terminals" stay as today: the text of the app, not its look |
| 2026-12-26 | dev | divergences of session-list | decided | Accepted: hidden status element, card kept while its name is edited, error of a hidden action at the top of the list, state under the name on narrow cards |
| 2026-12-26 | dev | G4 session-list | pass | Build green, pictures compared with the mock, today's content on the cards |
| 2026-12-26 | dev | G5 session-list | sent back | On narrow cards the request box loses its time, and "Resume" and "Dismiss" cover the cost on hover |
| 2026-12-26 | dev | G4 session-list, fixes | pass | The time has its own part in the request box; the buttons take the place of the time only. Build green |
| 2026-12-26 | dev | G5 session-list | pass | Two defects fixed. Unit 740, e2e 194 passed in the second round; removed tests reviewed by title, all on the look or on the pill |
| 2026-12-26 | dev | divergences of projects-and-start | decided | Accepted: avatar in the heading of a Resume group, grey avatar for a missing folder, filters hidden with no project, darker texts on Light glass for contrast |
| 2026-12-26 | dev | star of a project on the phone | decided | At the right, before "⋯": next to the name its touch area covered the middle of the row |
| 2026-12-26 | dev | G4 projects-and-start | sent back | Text readable through the sticky heading of Resume, star area in the row on the phone, name cut to one letter in a narrow list, focus ring of "Git Explorer" not checked |
| 2026-12-26 | dev | G4 projects-and-start, second round | sent back | The opaque heading of Resume, asked by the gatekeeper, went against the human decision of 2026-11-20 (`cool_slate_light.md`). Back to blur only, stronger. The other three points pass; the focus rings were there |
| 2026-12-26 | dev | question developer, Resume heading in a browser with no GPU | decided | Accepted: row text can show near the edges there; a background goes against the human decision of 2026-11-20 |
| 2026-12-26 | dev | G4 projects-and-start, third round | pass | Heading with no background, 20px blur, no slower frame in the measures; build green; pictures compared with the mock |
| 2026-12-26 | dev | tests of the look, whole browser suite | human decision | The human stopped the full run and asked to remove the superfluous tests first. The gatekeeper listed them by title; the tester removes them |
| 2026-12-26 | dev | complete e2e run | decided | Not repeated at the end of the test phase. The first reason was wrong: the CI does not run the e2e suite. So the complete run is done here, once, after the last source change |
| 2026-12-26 | dev | tester, two removals to confirm | decided | Accepted: contrast of "Loading…" (same tone as the text checked elsewhere) and equal effects in every theme |
| 2026-12-26 | dev | G5 projects-and-start | sent back | `ActionMenu`: Esc, X and a click outside do not give the focus back when the tap did not focus the button (Safari, iOS). All else green: unit 6531 |
| 2026-12-26 | dev | G4 projects-and-start, menu focus | pass | `ActionMenu` gives the focus back on every way to close. Build green |
| 2026-12-26 | dev | G5 projects-and-start | pass | Complete e2e run 1053 of 1054; the failure is a fault of the test (it read the scroll place before the click), proved and corrected, not a second complete run. Unit 6531, then 907 after the menu fix. Removed tests reviewed by title |
| 2026-12-26 | closing | CI of the pull request 65 | sent back | Regression of the branch: `TerminalMirror.snapshot()` serializes after an `await`, so output that comes in between shows twice. The local runs passed because the case depends on timing |
| 2026-12-26 | closing | snapshot regression | pass | Fixed, with a test that does not depend on timing and fails on the old code. Unit 6537, e2e 84 of the specs it can touch |
| 2026-12-26 | fix | type of the request | human decision | "Come bugfix!!": the analysis and the plan of `unified_ui` are corrected in place, on the branch `fix/unified_ui` |
| 2026-12-26 | fix | one place to write on the phone | decided | A tap on the terminal writes in the field; only while a request or a panel is open, typing goes to the terminal. The human asked for an improvement, and was told of the choice |
| 2026-12-26 | fix | G1 analysis | pass | Both raw requests kept; every point covered; web findings in Constraints |
| 2026-12-26 | fix | zoom of a phone in landscape in the browser | decided | Off there too: the spec says "on the phone, in the installed application and in the browser" |
| 2026-12-26 | fix | G2 requirements | pass | REQ-13, 16, 17, 46, 74, 75 changed; REQ-94 to REQ-103 new; the planner defaults hold |
| 2026-12-26 | fix | G3 coverage | pass | Two batches, phone-app and one-place-to-write; the colour of the status bar follows the view too; a tablet loses the zoom gesture as a phone does |
| 2026-12-26 | phone-app | change outside the interventions | decided | `ActionMenu.tsx`: the menu closes completely before its action, or it takes the focus back from the search field; the PC result is the same |
| 2026-12-26 | phone-app | G4 development | pass | Build green; screenshots of phone and PC seen; Chrome refuses the page's portrait lock outside full screen, so the manifest is what keeps portrait |
| 2026-12-26 | phone-app | installation before the end of the tests | human decision | The human asked to try the application on the phone; the Test phase was stopped, its test files stay in the working tree, and it must start again |
| 2026-12-26 | phone-app | trial on the phone | human decision | "Fighissimo!!!": the first changes are good |
| 2026-12-26 | phone-app | two more points | human decision | "Subagents" goes into the "⋯" menu; the key row gets the key that sends the queued messages now |
| 2026-12-26 | phone-app | sequence of the new key | decided | Ctrl+X then Ctrl+S, the default keys of `chat:sendNow`; source: Claude Code docs, interactive mode and keybindings (since 2.1.275). Label "Send now", after "Enter" |
| 2026-12-26 | phone-app | G1, G2, G3 for the two added points | pass | REQ-63 changed, REQ-104 new, INT-12 to INT-15 |
| 2026-12-26 | phone-app | G4 development, INT-12 to INT-15 | pass | Build green; screenshots seen; "Send now" tried on the real Claude Code 2.1.358: it never answers an open request |
| 2026-12-26 | phone-app | G5 tests | sent back | StatusBarColor reads `color(srgb …)` as almost black (REQ-94); all the rest green: 1351 unit, 198 browser |
| 2026-12-26 | phone-app | colour of the login page | decided | It declares the colour seen at the top edge, glow included; source REQ-94 |
| 2026-12-26 | phone-app | G5 tests, second round | pass | Colour fix checked: 308 unit, 66 browser, all green; the first round had 198 browser tests green |
| 2026-12-26 | one-place-to-write | rules of the tester | human decision | New `.claude/agents/sdd-tester.md` (commit 0b9d4f9): used from this batch on; the last tester also checks the tests that this fix added in phone-app against "one fact, one test, at one level" |
| 2026-12-26 | one-place-to-write | word still being composed at the end of a hold | decided | Accepted: only in the half second after an answer; it is in the SessionView spec, and the human checks it on the phone |
| 2026-12-26 | one-place-to-write | G4 development | pass | Build green; the hold follows the real Claude Code 2.1.358 with no false hold in four long answers |
| 2026-12-26 | one-place-to-write | G5 tests | pass | Complete runs: 6568 unit, 0 failed; 1065 of 1066 browser. The one failure was a test that expected the old behaviour (`every-screen`), corrected, 13 of 13. No source changed after the runs |
| 2026-12-26 | closing | complete suites | pass | All batches certified; pull request to `main` |
