# Knowledge base

| Entry | Kind | Scope | Rule | File |
|-------|------|-------|------|------|
| short-request-slugs | guideline | analysis, planning | Request slugs are short and specific; an evolution never chains the previous name | `entries/short-request-slugs.md` |
| electron-e2e-separate | guideline | planning, development, test | Electron e2e specs run in a separate group; the default e2e run never launches Electron, and no automatic cycle runs the Electron group: only the human starts it | `entries/electron-e2e-separate.md` |
| run-all-requested-items | guideline | any | A list of requested points runs cycle after cycle, with no stop for an "ok" between cycles | `entries/run-all-requested-items.md` |
| narrow-batch-tests | guideline | test | An intermediate batch runs its new tests, the tests of the files it changed and of their direct dependencies; existing e2e only when they exercise them | `entries/narrow-batch-tests.md` |
| chat-in-italian | guideline | any | Every chat message to the human is in Italian; artifacts, code and commits keep their own rules | `entries/chat-in-italian.md` |
| release-bumps-package-version | guideline | any | A requested new version sets `version` in `package.json` before the release is published | `entries/release-bumps-package-version.md` |
| no-kill-by-pattern | guideline | development, test | Never stop processes by name or pattern; a process you started is stopped only by its PID | `entries/no-kill-by-pattern.md` |
| wsl-keeps-ubuntu-working | guideline | any | A change made for WSL never breaks the app on Ubuntu | `entries/wsl-keeps-ubuntu-working.md` |
| limited-test-parallelism | guideline | development, test | Vitest at most 4 workers, Playwright at most 3; never two full suites at once | `entries/limited-test-parallelism.md` |
| tests-stop-their-processes | guideline | development, test | A test stops every process it starts, with a signal that reaches the real process; no process is left after a run | `entries/tests-stop-their-processes.md` |
| e2e-green-before-release | guideline | any | A release is published only after the complete e2e suite is green; failing e2e are fixed first | `entries/e2e-green-before-release.md` |
| pr-to-main-then-release | guideline | any | Every branch reaches `main` through a pull request; a release is tagged on `main` after the merge, never on an unmerged branch | `entries/pr-to-main-then-release.md` |
| tech-debt-register | guideline | any | A known defect left open by the human's decision is recorded in `.wall-e/tech-debt.md` (TD-n), and moved to "Closed" when a fix merges | `entries/tech-debt-register.md` |
| push-with-gh-auth | guideline | any | Push with the authentication of `gh` (already logged in); plain `git push` has no credentials | `entries/push-with-gh-auth.md` |
| delete-merged-branch | guideline | any | A merged or closed pull request deletes its source branch, on GitHub and locally (`--delete-branch`) | `entries/delete-merged-branch.md` |
| e2e-load-proof-time-limits | guideline | development, test | No e2e test fails only from load: timeouts and limits on measured durations are load-proof | `entries/e2e-load-proof-time-limits.md` |
| settings-updates-last | guideline | analysis, planning, development, test | The Updates section is always the last one of the settings popup | `entries/settings-updates-last.md` |
| macos-keeps-linux-tests | guideline | planning, development, test | A test adapted for macOS keeps passing on Linux; no Linux test is removed, weakened or turned off on Linux | `entries/macos-keeps-linux-tests.md` |
| tests-run-by-tester | guideline | test, orchestration | The orchestrator runs no test suite itself; every test run, the Linux container check included, goes through the wall-e-tester subagent | `entries/tests-run-by-tester.md` |
| tests-worth-writing | guideline | planning, test | Tests cover functions, not details of the look (exact colours, pixels, shadows); a superfluous test is removed, not rewritten | `entries/tests-worth-writing.md` |
| no-personal-folders | guideline | any | No command searches or walks through folders outside the work: never from `/`, the home folder or `/Users` | `entries/no-personal-folders.md` |
| build-after-tests | guideline | test | In the closing run of a plan, after writing the tests, the tester always runs the canonical build command | `entries/build-after-tests.md` |
| unit-tests-node-version | guideline | test, orchestration | Unit tests run from the first run with a Node that jsdom accepts (22.23.5 on the Mac), set for that command only; the nvm default never changes | `entries/unit-tests-node-version.md` |
