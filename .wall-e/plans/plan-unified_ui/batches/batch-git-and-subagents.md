---
batch: git-and-subagents
feature: Git and Subagents
closed_req: [REQ-57, REQ-58, REQ-59, REQ-60, REQ-61, REQ-62, REQ-63, REQ-64, REQ-65]
depends: [open-session, phone-writing]
---

# Batch — Git and Subagents

Requirements → `.wall-e/plans/plan-unified_ui/requirements.md`.

**The mock gives look and layout only.** When the buttons and the panels show, close and exclude each other stays as the module specs say. Never infer it from the script of the mock.

## Mock to open

File: `.wall-e/mockups/unified_ui/mock.html`. The table "What in the mock does not hold" of `.wall-e/analysis/unified_ui.md` outranks it.

| For | Selectors and functions | Pictures |
|-----|-------------------------|----------|
| Panel | `.mid`, `.side`, `.sh`, `.sb`; markup in function `side` | `desktop-git.png` |
| Header buttons | `.ib`, `.ib.on`; the buttons `git` and `agents` in `main` | `desktop-git.png` |
| Changes and diff | `.fl`, `.df`, `.df .a`, `.df .d`; markup in `V.git` | `desktop-git.png` |
| Subagents | `.card.running`, `.lab`, `.say`; markup in `V.agents` | — |
| Phone strip and sheets | `.strip`, `.sheet.git` inside `@container app (max-width:600px)` | `phone.png`, second screen |

The mock draws a flat list of files with one diff. The Git view has much more: see "What must stay". The mock hides the Subagents button and the strip when no subagent runs, and shows a number on them: do not copy either.

## What this batch builds

- **Subagents strip** → the Subagents button of the phone interface, as a row above the keys.

## Decisions

- **Width.** The panel takes the width of the mock. The History tab and the diffs scroll sideways inside the panel when they do not fit. The page never does.
- **Close button.** The panel has the X of the mock on the PC interface too. It does what a second click on the header button does today.
- **Connections.** The page reads the subagents only while their panel is open, as today.
- **Strip.** It shows for every session, hosted, external or ended, as the button does today. It always reads "Subagents". On an external session it sits above the bottom block. The "Subagents" entry of the phone menu goes.
- **Sheet.** It covers the terminal, and the terminal keeps its size, as today.

## Interventions

INT-1 is not used.

| ID | Type | Where | What | REQ | Depends |
|----|------|-------|------|-----|---------|
| INT-2 | modify | `src/web/activity/TurnPanelButton.tsx`, `src/web/git/GitExplorerButton.tsx` | New look with the pressed state. The rules on when they show stay. | REQ-60, REQ-62 | — |
| INT-3 | modify | `src/web/git/GitExplorerPanel.tsx`, `src/web/git/RepositoryList.tsx`, `src/web/git/ChangesTab.tsx`, `src/web/git/DiffView.tsx` | Panel and Changes in the style of the mock, with branch, refresh and close. Sheet on the phone interface. | REQ-57, REQ-59, REQ-61 | — |
| INT-4 | modify | `src/web/git/HistoryTab.tsx`, `src/web/git/CommitDetail.tsx` | History and commit detail in the new style, readable in the narrow panel. | REQ-61 | INT-3 |
| INT-5 | modify | `src/web/activity/TurnPanel.tsx`, `src/web/activity/TurnTreeView.tsx`, `src/web/activity/SubagentCard.tsx`, `src/web/activity/SubagentConversation.tsx` | Same panel and sheet for Subagents, with the rows in the style of the mock. The content and the rules stay. | REQ-57, REQ-59, REQ-64, REQ-65 | — |
| INT-6 | modify | `src/web/sessions/SessionView.tsx`, `src/web/external/ConversationView.tsx`, `src/web/phone-layout.css` | New place of panels and sheets. One at a time stays. The terminal fits once, after the effect of the panel. | REQ-57, REQ-58, REQ-92 | INT-3, INT-5 |
| INT-7 | create | web, activity area | The strip, which reads "Subagents" and opens the Subagents sheet. | REQ-63 | INT-5 |

## What must stay

- Git: tabs "Changes" and "History", groups "Staged" and "Unstaged", kinds and renames, the graph with its lanes, "Load more", commit detail, repository list with colours and filter, notes for binary and cut diffs, Git errors inside the panel.
- Git reads: at open, at "Refresh" and at the end of a turn. No periodic read.
- Subagents: nested rows, workflow subagents, "No subagents running.", stopped and finished states inside a conversation, "Back" and Esc, the scroll place of the tree.
- The conversation of a subagent stays open when it ends.
- Both panels are closed when a session opens.
- The slide of the panel, one resize sent at its end, and no effect with reduced motion.

## Tests that change by design

- Width, header and close button of the panels on the PC interface (e.g. `git-explorer`, `git-explorer-transitions`, `turn-panel`; `desktop-git-explorer-window` and `desktop-turn-panel-window` in the Electron group).
- On the phone, a sheet in place of a panel over the content, and the strip in place of the header button (e.g. `phone-screen`).

Tests of the Git data, of the filter, of the presence and the names of the two buttons, and of the content of a conversation must pass unchanged.

## Quality to check here

REQ-87 to REQ-93 on the two panels and sheets. Check the contrast of added and removed lines, and a window 1100px wide with the list and a panel open.

## Human acceptance

### Scenario: the user reads the Git changes beside the terminal

- REQ → REQ-57, REQ-60, REQ-61
- Given → a session is open on the PC in a folder with a repository
- When → the user presses the Git button and chooses a file
- Then → the panel beside the terminal shows its diff, and the terminal stays fully visible

### Scenario: the user changes panel

- REQ → REQ-58, REQ-62
- Given → the Git panel is open on the PC
- When → the user presses the Subagents button
- Then → the Subagents panel takes the place of the Git panel

### Scenario: the last subagent ends

- REQ → REQ-62, REQ-64
- Given → the Subagents panel is open with one running subagent
- When → that subagent ends
- Then → the panel stays open and says that no subagent runs
- And → the button stays in the header

### Scenario: the user follows a subagent from the phone

- REQ → REQ-59, REQ-63, REQ-65
- Given → two subagents run, and the strip above the keys reads "Subagents"
- When → the user taps the strip and then a subagent
- Then → a sheet rises with the list, and then shows the conversation of that subagent
