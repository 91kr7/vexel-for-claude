# Gates — macos_support

| Date | Phase | Gate | Verdict | Reason |
|------|-------|------|---------|--------|
| 2026-12-01 | analysis | question analyst fix or evolution | decided | Evolution: `desktop_app.md`, `mac_title_bar.md`, `app_processes.md` leave macOS out of scope |
| 2026-12-01 | analysis | questions analyst window, keys, distribution, versions | escalated | Business choices: visible behaviour and scope |
| 2026-12-01 | analysis | questions analyst window, keys, distribution, versions | human decision | Dots drawn by the app (no native buttons); Cmd in place of Ctrl; install by hand from the repository, no signing; only Golden Gate on Apple silicon |
| 2026-12-01 | analysis | G1 analysis | pass | 138 lines, `ordinary`; no placeholders; raw request kept; Mac conventions (menu bar, Dock, Cmd+W/Q, Keychain) trace to "adattarla per macOS" |
| 2026-12-01 | plan | G2 requirements | pass | REQ-1..68 trace to the spec; REQ-22 from `desktop_app.md` launch rules, REQ-57 from `settings_dialog.md` key rules; REQ-67/68 kept as the port's yes/no check of the suites |
| 2026-12-01 | plan | question planner Mac key map | decided | Alt → ⌃⌘, Ctrl → ⌘, stop ⌃⇧⌘Q; spec Assumptions leave the Alt key to later phases |
| 2026-12-01 | plan | question planner key text | decided | Mac symbols ⌃⌥⇧⌘; follows the human choice of Mac keys |
| 2026-12-01 | plan | question planner install folder | decided | `~/Applications`, override kept; per-user like the Linux menu entry (`src/desktop/menu-entry.ts`) |
| 2026-12-01 | plan | question planner dropped file | decided | Backslash escapes and a trailing space, as the macOS Terminal; spec "Keys on macOS" |
| 2026-12-01 | plan | question planner Linux-only tests | decided | Tests needing real D-Bus or `/proc` run only on Linux by a platform condition; all other tests pass on macOS; minimal intervention |
| 2026-12-01 | plan | G3 coverage | sent back | Test-only INTs in developer batches (sessions-on-mac INT-2..4, processes-on-mac INT-4, desktop-launch INT-6, mac-notifications INT-4, mac-terminal INT-5); e2e baseline on macOS (464 red): `playwright.config.ts` reads `/proc`, `/private/var` paths, 500 on session start after ~600 tests |
| 2026-12-01 | plan | REQs with no source change | decided | Close by verification on macOS with the batch tests; REQ-65/66 by the platform checks, REQ-67/68 by the closing run of the last batch |
| 2026-12-01 | plan | G3 coverage | pass | Only source INTs with existing paths; test work in "Tests to adapt on macOS"; REQ-1/2/7/8/9 closed by verification, REQ-65..68 by platform checks and the closing run; every closed REQ in a scenario |
| 2026-12-01 | dev | G4 development, sessions-on-mac | pass | Build green (re-run); files explained by INT-1 (`external-session-check.ts`) and INT-2 (`session-registry.ts`) plus their specs; cause of the 500: node-pty 1.1.0 keeps a spare `/dev/ptmx` per spawn on macOS |
| 2026-12-01 | dev | divergence sessions-on-mac: node-pty kqueue leak | decided | Left as is: one non-pty descriptor per spawn, no effect on the pty limit; the only fix is a prerelease node-pty that also changes Linux |
| 2026-12-01 | test | human teaching: tests already pass on Linux | human decision | Knowledge base `macos-keeps-linux-tests`: tests adapted for macOS keep passing on Linux; the Linux container check stays outside the repository |
| 2026-12-01 | test | G5 tests, sessions-on-mac | sent back | Work list "Temp folder paths" covers all browser e2e specs with `CWD:`; 37 left unchanged |
| 2026-12-01 | test | `session-cards.spec.ts:269` border colour read during the transition | decided | Test does not mirror the contract (final colour): retrying assertion, same expected value |
| 2026-12-01 | test | G5 tests, sessions-on-mac | pass | macOS re-run: 224 unit, 467 e2e green; Linux container: 198 unit green, 466/467 e2e (`fixed-order.spec.ts:127` flaky also on 922fcda); only test files and `playwright.config.ts`; no `.only`/`.skip`; REQ-3..6 tested, REQ-1/2/7/8/9 verified |
| 2026-12-01 | test | 5 s timeouts of hosted-session unit tests on macOS under load | pass | Seen on 922fcda too, gone with the machine less busy; to watch in the closing run (REQ-67) |
| 2026-12-01 | dev | G4 development, processes-on-mac | sent back | REQ-10 gap: `process-kind.ts` misses the macOS Electron executable; argv split at spaces breaks `argv[0]` with spaces in the path |
| 2026-12-01 | dev | divergences processes-on-mac | decided | Circular import `mac-process-reader.ts` ↔ `process-reader.ts` and whole-second start marks accepted: the alternatives change the Linux file |
| 2026-12-01 | dev | G4 development, processes-on-mac | pass | Build and desktop build green (re-run); files of INT-1..3 plus `process-kind.ts` (REQ-10 gap, gatekeeper decision), specs and indexes; Linux paths unchanged |
| 2026-12-01 | test | G5 tests, processes-on-mac | pass | macOS re-run: 201 unit, 13 e2e green; Linux container: 221 unit and 13 e2e green, `process-reader.test.ts` "only processes of the current user" red also on 8224b78 in the container (pid 1 of `--init` runs as the same user); only test files; no `.only`/`.skip`; REQ-10..12 tested |
| 2026-12-01 | test | 3 red tests of `backend-launcher.test.ts` on macOS (`ss`, temp path) | pass | Baseline failures, in the work list of `desktop-launch` |
| 2026-12-01 | test | leftover test servers of `backend-launcher.test.ts` (PIDs 94388, 17486, 45845, 54371) | escalated | Left by runs before the fix of `desktop-launch`; stop by PID denied by the permission classifier: for the human |
| 2026-12-01 | dev | G4 development, usage-keychain | pass | `tsc -b` green (re-run); only `claude-credentials-token.ts`, its spec and the `app` index; no log or file write of the token |
| 2026-12-01 | dev | divergence usage-keychain: Keychain read only for the default `~/.claude` | decided | Accepted: a fixture folder never reaches the real Keychain; a `CLAUDE_CONFIG_DIR` folder uses another item name in Claude Code |
| 2026-12-01 | test | G5 tests, usage-keychain | pass | macOS re-run: 82 unit, 21 e2e (`plan-usage.spec.ts`) green; Linux container: 82 unit green; only test files and `test-support.ts`; one `context.skip()` only when run as root (unreadable-file case), not a hidden failure; REQ-13..15 tested |
| 2026-12-01 | dev | G4 development, desktop-launch | pass | `tsc -b` and desktop build green (re-run); files of INT-1..5, specs and indexes; nothing installed in the real `~/Applications` |
| 2026-12-01 | dev | divergence desktop-launch: reopen from Spotlight of a window closed to the menu bar | decided | Electron sends `activate`, not `second-instance`; covered by `batch-menu-bar-dock/INT-3` (REQ-39), next in the plan |
| 2026-12-01 | dev | divergence desktop-launch: bundle executable path not in `process-kind.ts` | decided | No visible effect: the rule marks only an Electron with the test environment and the app's folder |
| 2026-12-01 | dev | `.archi` assumption "Menu entry folder" is Linux only | decided | Left as is; the macOS folder lives in the `menu-entry.md` spec |
| 2026-12-01 | test | G5 tests, desktop-launch | pass | macOS re-run: 82 unit green, no new leftover server, nothing in `~/Applications`; Linux container: `src/desktop` 432 green; only test files; `skipIf` only for platform tools (`codesign`, `iconutil`, Desktop Entry); REQ-16..20, 22..24 tested, REQ-21 and the INT-5 wiring left to the human acceptance (no Electron run) |
| 2026-12-01 | dev | G4 development, mac-window | pass | `tsc -b` and desktop build green (re-run); `main.ts`, `window-actions.ts` and their specs; Linux options unchanged |
| 2026-12-01 | dev | divergence mac-window: app-level `AppleActionOnDoubleClick` | decided | Accepted: written in the app's own defaults domain (Electron's under `npm run desktop`), the system setting is untouched; double click to be confirmed in the human acceptance |
| 2026-12-01 | test | G5 tests, mac-window | pass | macOS and Linux container: `window-actions.test.ts` 26 green; tester ran 44 page e2e of the window buttons; only one test file; REQ-27..30 tested, `main.ts` window options (REQ-25, 26, 29, 31) left to the human acceptance (no Electron run) |
| 2026-12-01 | test | Electron e2e helpers use `ss` and `xprop` | pass | Electron group is the human's (`electron-e2e-separate`); noted for the final report |
| 2026-12-01 | dev | G4 development, menu-bar-dock | sent back | The macOS app menu drops Reload and Toggle Developer Tools that Linux keeps: View menu with those roles only, no zoom or full screen |
| 2026-12-01 | dev | divergences menu-bar-dock | decided | Accepted: `menuBarIconFile` as a separate export (Linux tests unchanged), menu in `mac-app-menu.ts`, default macOS app-menu items (⌘H), `Template` icon file names required by Electron |
| 2026-12-01 | dev | G4 development, menu-bar-dock | pass | `tsc -b` and desktop build green (re-run); View menu with reload, force reload, dev tools only; files of INT-1..4 plus `mac-app-menu.ts`, specs and index |
