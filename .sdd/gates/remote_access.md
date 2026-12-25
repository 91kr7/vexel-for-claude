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
