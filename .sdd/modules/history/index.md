# Module history

| Component | Type | Path | Responsibility | Spec |
|-----------|------|------|----------------|------|
| SessionHistory | backend service | `src/server/history/session-history.ts` | Reads the past Claude Code sessions under `<claudeDir>/projects`, and of one WSL distribution, read-only | `specs/session-history.md` |
| ExternalSessionCheck | backend service | `src/server/history/external-session-check.ts` | Ids and data of the sessions that run in a live process the client does not host, on Windows also in each running WSL distribution | `specs/external-session-check.md` |
| PastSessionListRoute | REST endpoint | `src/server/history/past-session-list-route.ts` | `GET /api/past-sessions`: past sessions grouped by environment and folder, with an empty group per stopped distribution, most recent first, with the favorite mark and the folder availability | `specs/past-session-list-route.md` |
| PastSessionFavoriteRoute | REST endpoint | `src/server/history/past-session-favorite-route.ts` | `PUT /api/past-sessions/:id/favorite`: sets or clears the favorite mark of a past session by its Claude Code session id | `specs/past-session-favorite-route.md` |
| ResumeSessionRoute | REST endpoint | `src/server/history/resume-session-route.ts` | `POST /api/past-sessions/:id/resume`: resumes a past session in the client; exports the resume step `resumePastSession` | `specs/resume-session-route.md` |
| ResumeDialog | UI component | `src/web/history/ResumeDialog.tsx` | Dialog with a search bar and an "Only Favorites" toggle over one radio row per past session, with its favorite star button, grouped under the environment on Windows and sticky one-line mono folder paths, a stopped distribution opened on request, to resume it with "Resume" | `specs/resume-dialog.md` |
| RunningElsewhereWarning | UI component | `src/web/history/RunningElsewhereWarning.tsx` | Amber warning dialog, with the text in the amber banner, before resuming a session that runs in another terminal | `specs/running-elsewhere-warning.md` |
