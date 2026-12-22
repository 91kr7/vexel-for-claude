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
