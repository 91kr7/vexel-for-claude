# Gates — android_install

| Date | Phase | Gate | Verdict | Reason |
|------|-------|------|---------|--------|
| 2026-12-25 | analysis | question analyst type | decided | Evolution: `remote_access.md` does not cover the installation |
| 2026-12-25 | analysis | question analyst kind of app | decided | Installed from the browser, own icon, no browser bars; no separate APK. It gives the benefit the request names, the larger screen |
| 2026-12-25 | analysis | question analyst bars | decided | Only the browser bars; the clock, the battery and the Android gestures stay |
| 2026-12-25 | analysis | question analyst browser | decided | Chrome on Android; the exact message is not known and does not block |
| 2026-12-25 | analysis | G1 analysis | pass | ordinary, 110/200 lines; way back, reload and unreachable message trace back to the loss of the browser bars |
| 2026-12-25 | analysis | branch | decided | The analysis and the plan stay uncommitted until `feat/remote_access` is merged; then `feat/android_install` opens from `main` |
| 2026-12-25 | plan | questions planner PC off at the start, install button, installed app only | decided | Planner defaults kept: Chrome's own page when the app starts with the PC off, Chrome's own install action, new controls in the installed app only |
| 2026-12-25 | plan | G2 requirements | pass | REQ-1..19 in 3 features cover the spec; REQ-15 is derived from the loss of the browser bars and accepted |
| 2026-12-25 | plan | design constraints | decided | Public files in the exact open list of the gate, no service worker, relative addresses, nothing new on the local client |
| 2026-12-25 | plan | planner choices: screens, landscape, check every 10 s, no pull to reload, 5 s request limit | decided | Accepted: each one serves REQ-5 or REQ-11..16, in the installed app only; the request limit also holds in a browser tab and changes no layout |
| 2026-12-25 | plan | G3 coverage | pass | 2 batches, 16 INTs, REQ-1..19 all covered; no cycle, no departure |
| 2026-12-25 | dev | branch | human decision | `feat/android_install` opens from `feat/remote_access`, not from `main`: the human wants the app before the merge |
| 2026-12-25 | dev | `README.md` "nothing but a login page" | decided | No longer exact: the developer of the next batch corrects the sentence |
| 2026-12-25 | dev | G4 installation | pass | INT-1..6 done, diff and icons reviewed, four exact public `GET` entries, typecheck and page build re-run green |
| 2026-12-25 | test | G5 installation | pass | Only test files changed, no disabled test; 395 unit and 26 e2e passed; the installation on a real phone is left to the human |
| 2026-12-25 | test | try on the phone | human decision | The human allowed a rebuild of `dist/web` and a restart of their Vexel after these tests |
| 2026-12-25 | test | real device, installation | human decision | The human installed Vexel on their Android phone and says it works; full app or shortcut not told |
| 2026-12-25 | dev | G4 use-without-browser-bars, round 1 | sent back | REQ-5 in landscape: a swipe does not scroll the terminal, the focus can open the keyboard; a 2-column size reaches the session at a rotation |
| 2026-12-25 | dev | `SessionView.tsx` outside the INTs, `wake()` when the PC answers again, header hidden with the keyboard in landscape | decided | Accepted: they serve REQ-5 and REQ-16, in the installed app only |
| 2026-12-25 | dev | the terminal waits for a finished layout, everywhere | decided | Accepted: the wrong size at a rotation predates the batch and also hits a browser tab; with a steady window nothing changes |
| 2026-12-25 | dev | G4 use-without-browser-bars, round 2 | pass | INT-1..10 done, three landscape points closed, no test or plan file touched, typecheck and page build re-run green |
| 2026-12-25 | test | G5 use-without-browser-bars | pass | Only test files changed, no disabled test, REQ-5 and REQ-11 to REQ-16 covered, no code defect. Tester's closing run: unit 6393 passed on macOS and 6387 on Linux, e2e 1232 passed and 1 failed |
| 2026-12-25 | test | `clickable-links.spec.ts:175`, failed once in the closing run | escalated | Not reproduced in about 200 targeted runs, cause unknown. Not compared with `main`: it does not reproduce on demand, and the CI does not run e2e. The branch changes `SessionView.tsx`, so a link with this work is not excluded |
