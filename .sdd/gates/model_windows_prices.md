# Gates — model_windows_prices

| Date | Phase | Gate | Verdict | Reason |
|------|-------|------|---------|--------|
| 2026-12-22 | analysis | question analyst type | decided | Fix: `session_usage.md` lines 39 and 52 already require the model's own window and prices; own file and slug, as `terminal_clip` |
| 2026-12-22 | analysis | question analyst symptom | decided | Checked on local transcripts and code: `usage` format unchanged; `context-window.ts` and `price-list.ts` miss the 5.6 models |
| 2026-12-22 | analysis | question analyst scope | human decision | All current models, and an unknown Claude model counts as 1,000,000; its cost stays incomplete |
| 2026-12-22 | analysis | G1 analysis | pass | narrow, 74/80 lines; windows and prices match the official docs read on 2026-12-22 |
| 2026-12-22 | plan | G2 requirements | pass | REQ-1..11 in 2 features cover the spec; the three planner assumptions kept (marker on any id, Claude 3 family known, unknown model has no price) |
| 2026-12-22 | plan | G3 coverage | sent back | `batches.md` assumption "Ids of cloud providers": `claude-opus-4-5@20251101` goes from a right 200,000 to a wrong 1,000,000, against REQ-4 |
| 2026-12-22 | plan | G3 coverage | pass | Date suffix `-` or `@` for the window; 2 independent batches, REQ-1..11 covered, all paths exist |
| 2026-12-22 | dev | G4 context-window | pass | Build re-run green; diff is `context-window.ts`, its spec and index row; aliases `claude-opus-4-0` and `claude-sonnet-4-0` accepted under REQ-4 |
| 2026-12-22 | test | G5 context-window | pass | Tester: 105 unit/REST, 49 e2e green; only test files changed, no disabled test, REQ-1..7 covered; result taken from the tester (knowledge base `tests-run-by-tester`) |
| 2026-12-22 | dev | finding tester: `@YYYYMMDD` ids have no price | decided | Kept as today: the plan leaves the price list id matching unchanged; the cost shows "incomplete", no wrong figure |
| 2026-12-22 | dev | G4 estimated-cost | pass | Build re-run green; four entries match the pricing page, existing entries unchanged and compared with it, Haiku 5.5 tiers included |
| 2026-12-22 | test | question tester: full Chromium 1248 missing | decided | Install it with the command of `.archi`; rerun only `e2e/terminal-width.spec.ts` |
| 2026-12-22 | test | G5 estimated-cost | pass | Tester: closing pass unit 5802 green (19 platform skips), e2e 1142 green plus the 20 of `terminal-width.spec.ts` after the browser install; only test files changed, REQ-8..11 covered |
| 2026-12-22 | closing | reintegration | decided | Pull request instead of a local merge (knowledge base `pr-to-main-then-release`) |
