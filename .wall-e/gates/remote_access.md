# Gates — remote_access

| Date | Phase | Gate | Verdict | Reason |
|------|-------|------|---------|--------|
| 2026-12-25 | analysis | who answers the questions | human decision | The request says the orchestrator coordinates and answers any question; business choices are decided here and listed in the final report |
| 2026-12-25 | analysis | question analyst type | decided | Evolution: `claude_sessions_client.md` lines 181-182 put remote access and authentication out of scope |
| 2026-12-25 | analysis | question analyst remote powers | decided | Full use after login: the request says "usare Vexel da remoto" |
| 2026-12-25 | analysis | question analyst encryption | decided | Never unencrypted; Vexel creates its own certificate, trusted once on the iPhone. The request names no domain, only a public IP. A certificate supplied by the user or by a public authority stays out of scope |
| 2026-12-25 | analysis | question analyst phone screen | decided | Main flow usable on an iPhone; the other screens reachable, not redesigned |
| 2026-12-25 | analysis | question analyst availability | decided | Only while Vexel runs and the PC is awake; the switch survives a restart |
| 2026-12-25 | analysis | G1 analysis | pass | ordinary, 153/200 lines; the extra keys of the phone and the 12 characters trace back to use from the iPhone and to the login exposed to the internet |
| 2026-12-25 | plan | questions planner login duration, block, restart | decided | Planner defaults kept: 24 h, 5 failures in 15 min block one address for 15 min, a restart ends the logins (nothing stored on disk) |
| 2026-12-25 | plan | question planner router port | decided | Same number outside and inside; an extra field is not in the request |
| 2026-12-25 | plan | G2 requirements | pass | REQ-1..45 in 6 features cover the spec; none goes beyond it |
| 2026-12-25 | plan | security constraints of the design | decided | Added for the planner: separate encrypted listener, protected cookie, origin check on live streams, private files, IPv6 counted by /64 |
| 2026-12-25 | plan | npm package | decided | `@peculiar/x509` 3.1.0, MIT, updated 2026-10-27 (npm registry); transitive licences checked by the developer |
| 2026-12-25 | plan | shared terminal size | decided | Accepted: needed by REQ-34 and REQ-41; the PC shows a session narrow while the phone uses it. To list in the final report |
| 2026-12-25 | plan | G3 coverage | sent back | remote-use INT-8 and INT-9 are tests, which the developer cannot write; REQ-23 and REQ-37 need an INT that builds the behaviour |
| 2026-12-25 | plan | G3 coverage | pass | Finding fixed: REQ-37 closes in login (INT-6), REQ-23 in remote-use (INT-2 to INT-4); 6 batches, REQ-1..45 covered |
| 2026-12-25 | dev | extra package `reflect-metadata` | decided | Accepted: `@peculiar/x509` does not load without it; Apache-2.0, no dependencies |
| 2026-12-25 | dev | `engines` stays `>=22` | decided | Only the creation of a certificate needs 22.12; noted in `.archi` |
| 2026-12-25 | dev | `.archi` | decided | Corrected by the gatekeeper: listener line and dependency table |
| 2026-12-25 | dev | G4 remote-access-settings | pass | Build re-run green; diff explained by INT-1..10; no test or plan file touched by the developer |
| 2026-12-25 | test | G5 remote-access-settings | pass | Tester: 252 unit (macOS and Linux container), 242 related server tests, 61 e2e green after two test fixes; only test files and test configuration changed, no disabled test; every REQ covered; result taken from the tester (`tests-run-by-tester`) |
| 2026-12-25 | dev | G4 certificate | pass | Build re-run green; diff explained by INT-1..5; one-at-a-time authority; the failed daily check keeps the listener open, with the notice in the section |
| 2026-12-25 | test | G5 certificate | pass | Tester: 298 unit, 14 e2e green; only test files changed, no disabled test; renewal and 24-hour check proved with a strict client; result taken from the tester |
| 2026-12-25 | dev | INT-6 in `src/server/application-routes.ts`, INT-7 and INT-10 as one hook | decided | Accepted: same behaviour, easier to test |
| 2026-12-25 | dev | limits and headers beyond the batch (30 s request limit, `nosniff`, content policy) | decided | Accepted: they only refuse more |
| 2026-12-25 | dev | G4 login | sent back | The cookie has no `Max-Age`: Safari can drop it before the 24 hours of REQ-31, against REQ-36. Expected `Max-Age=86400`; the backend keeps deciding the expiry |
| 2026-12-25 | dev | G4 login | pass | Cookie fixed, one shared constant; build green; gate, block, register, page and wiring reviewed; no test or plan file touched by the developer |
| 2026-12-25 | dev | port exposed on the internet | human decision | The public port can differ from the port of the PC. Replaces the gatekeeper decision "same number outside and inside"; analysis and plan corrected, new batch after login |
| 2026-12-25 | plan | G2 and G3, public port | pass | REQ-46..53 cover the human decision; batch `public-port`, 6 INTs on existing paths, after login; certified batches unchanged |
| 2026-12-25 | test | two spec differences found by the tester (long address with a login; `hold()` after the expiry) | decided | The code is safe, the specs of RemoteListener and LoginRegister are corrected in the next batch |
| 2026-12-25 | test | G5 login | pass | Tester: 1181 unit, 85 e2e green, 452 on Linux; every route refused with no login, wrong or expired token; only test files changed, no disabled test |
| 2026-12-25 | dev | G4 public-port | pass | Typecheck and page build re-run green; diff explained by INT-1..6 plus one style rule for the help texts; the listener also restarts when only "Port" changes behind a fixed public port |
| 2026-12-25 | test | G5 public-port | pass | Tester: 464 unit, 18 e2e green, login and live update through a port forwarder; only test files changed, no disabled test; Linux run left to the closing pass |
| 2026-12-25 | dev | switch off that cannot be saved | decided | Accepted: it closes first and saves after; remote access stays closed until the next switch on or a restart |
| 2026-12-25 | dev | stale "Active" in the section after a failed switch off | decided | Fixed with batch remote-use: the section loads the settings again after a failed change |
| 2026-12-25 | dev | G4 disconnection | pass | Typecheck re-run green, diff reviewed; LoginRoute and RemoteAccessStore touched too, explained by REQ-38 |
| 2026-12-25 | test | G5 disconnection | pass | Tester: 219 unit, 21 e2e green; the server tests fail when the wiring is removed; only test files changed, no disabled test |
| 2026-12-25 | dev | wake signal in `useTurn` (Subagents panel), outside the INTs | decided | Accepted: the batch decision says each live connection opens again |
| 2026-12-25 | dev | automatic terminal answers do not take the size | decided | Accepted: it avoids a loop between two open pages |
| 2026-12-25 | dev | G4 remote-use | pass | Typecheck re-run green, diff reviewed; local client never fires the wake signal |
| 2026-12-25 | dev | public port field | human decision | The human withdraws the need: the page calls its own origin, so Vexel must work behind any router port with no setting for it |
| 2026-12-25 | dev | how to do without the field | decided | Remove "Public port"; the Origin check compares with the `Host` of the request and with the public address, any port. Another site, or another port of the same address, stays refused. New batch after remote-use |
| 2026-12-25 | plan | G2 and G3, any router port | pass | REQ-46..53 withdrawn, REQ-54..57 cover the new human decision; batch `any-router-port`, 9 INTs on existing paths; `400` of Node for a missing `Host` accepted |
| 2026-12-25 | test | intermittent timeout of `session-registry.test.ts` | decided | Code and test not changed by the batch; the tester of the last batch finds the cause and compares with `main` |
| 2026-12-25 | test | G5 remote-use | pass | Tester: 172 e2e green, 1096 unit green plus the intermittent one above; the tests fail when the features are turned off; only test files changed, no disabled test |
| 2026-12-25 | dev | G4 any-router-port | pass | Diff reviewed: `publicPort` gone from the source, raw headers checked, INT-1..9 done; page build and source typecheck green by the developer; `tsc -b` red only in 6 test files of the withdrawn REQs, handed to the tester |
| 2026-12-25 | test | G5 any-router-port | pass | Tester: 498 unit, 28 e2e green, typecheck green again; two unknown router ports at once, a page on another port refused; only test files changed, no disabled test |
| 2026-12-25 | dev | phone styles in their own file, viewport meta set at runtime | decided | Accepted: departs from the path of INT-6 only; it keeps landscape and the PC untouched |
| 2026-12-25 | dev | G4 phone-screen | pass | Typecheck re-run green, diff and styles reviewed; INT-1..13 done, one phone condition; page build green by the developer |
| 2026-12-25 | test | real device | human decision | The human connected from a real Android phone, through the router; remote access is active on port 4002 of the PC |
| 2026-12-25 | test | closing run interrupted | decided | The restart of the user's Vexel stopped the tester; the same tester was resumed with the same brief |
| 2026-12-25 | test | G5 phone-screen, round 1 | sent back | REQ-42: the terminal text leaves its panel on a space or inserted text with the keyboard open; REQ-44: "Close Git Explorer" 37.5 px wide. Unit suite green on macOS; e2e 1204 passed, 3 failed |
| 2026-12-25 | test | `session-registry.test.ts` | decided | Race in the fake CLI, present on `main` too; fixed in `test-support/fake-claude.mjs` |
| 2026-12-25 | test | `clickable-links.spec.ts:143` | decided | One failure in the full suite, 30 of 30 alone; outside the perimeter, watched in the next full run |
| 2026-12-25 | dev | private methods of xterm.js in SessionView | decided | Accepted: no public call moves the hidden field; optional calls, phone layout only, same idiom as `renderServiceOf` |
| 2026-12-25 | dev | G4 phone-screen, round 2 | pass | Diff explained by the two defects, no test or plan file touched, typecheck and page build re-run green |
| 2026-12-25 | test | closing run, round 2 | human decision | The human stopped the tester during the Linux run, then asked to start it again. Before the stop: phone 38/38, unit 6330 green, e2e 1208 passed and 1 failed (`list-width.spec.ts:424`, early read of the columns, test changed) |
| 2026-12-25 | test | closing run | human decision | No merge now: the installable app comes first, on top of this branch. The full suites run once, at the end of `android_install`, for both plans |
| 2026-12-25 | test | phone-screen status | decided | Stays `implemented`: open points are `list-width.spec.ts:424`, a long composition test and the whole Linux suite |
| 2026-12-25 | test | real device, phone-screen | sent back | REQ-42: where the user types, only two rows show and the third is drawn over the second (human report, Android) |
| 2026-12-25 | test | overlapping rows while typing | human decision | The human no longer sees it and asks to go on; the search stopped with no cause proved. The closing tests cover a message of several rows with the keyboard open |
| 2026-12-25 | test | G5 phone-screen | pass | `list-width.spec.ts:424` closed (early read in the test, 15/15 and green in the full run), long composition and multi-row message covered, whole Linux suite green. Open: `clickable-links.spec.ts:175`, see `.wall-e/gates/android_install.md`; the cause of the overlapping rows is not proved |
