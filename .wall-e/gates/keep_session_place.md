# Gates — keep_session_place

| Date | Phase | Gate | Verdict | Reason |
|------|-------|------|---------|--------|
| 2026-12-30 | startup | `/wall-e` or `/wall-e-fix` | decided | `/wall-e`: the application does what `fixed_order` REQ-3 says, the human now wants a different rule |
| 2026-12-30 | analysis | question analyst fix or evolution | decided | Evolution; source `fixed_order` REQ-3 |
| 2026-12-30 | analysis | question analyst place inside "Needs Input" | decided | End of the group, as today; the request is about the place in the group the session comes from |
| 2026-12-30 | analysis | default "Resume here" keeps the place | decided | Corrected: it starts a new session with a new id; source `fixed_order` requirements, "Resume Here" |
| 2026-12-30 | analysis | G1 analysis | pass | narrow, 66/80 lines; every requirement traced to the request or to today's behaviour |
