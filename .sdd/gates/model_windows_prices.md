# Gates — model_windows_prices

| Date | Phase | Gate | Verdict | Reason |
|------|-------|------|---------|--------|
| 2026-12-22 | analysis | question analyst type | decided | Fix: `session_usage.md` lines 39 and 52 already require the model's own window and prices; own file and slug, as `terminal_clip` |
| 2026-12-22 | analysis | question analyst symptom | decided | Checked on local transcripts and code: `usage` format unchanged; `context-window.ts` and `price-list.ts` miss the 5.6 models |
| 2026-12-22 | analysis | question analyst scope | human decision | All current models, and an unknown Claude model counts as 1,000,000; its cost stays incomplete |
| 2026-12-22 | analysis | G1 analysis | pass | narrow, 74/80 lines; windows and prices match the official docs read on 2026-12-22 |
