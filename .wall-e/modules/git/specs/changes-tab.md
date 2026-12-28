---
module: git
component: ChangesTab
type: UI component
---

# ChangesTab

**Purpose** → the changed files of the covered repositories, one group per repository, and the diff of the chosen file.

## Contract

Description:
- the file list on top with its own scroll, at most 40 % of the height while a diff shows. The diff below it is a bordered box as high as its lines, up to the rest of the height.
- when a diff opens, the list keeps the chosen file in view.
- a window at most 420 px high → the list and the diff share one scroll, and the chosen file goes to the top.

Props:
- `repositories` → the covered repositories (CoveredRepository of useRepositoryLookup), in list order.
- `changes` → the states of useChanges, one per repository, in the same order.
- `colors` → optional, the colour of each repository, in the same order; default: repositoryColor of its position.
- `several` → optional, true to group by repository; default: more than one repository. GitExplorerPanel sets it when the folder covers several repositories, so a filter on one keeps its group.

Shows, with one repository and `several` false (no repository group, as before `plan-multi_repo_workspace`):
- loading → a progress indicator "Loading…";
- a git error → its message in an ErrorMessage;
- no changes → "No uncommitted changes";
- changes → the file list "Changed files" and the diff area below.

Shows, with `several`:
- one group per repository, in list order: a region named after the repository, headed by its colour mark (`colors`) and the repository name, with the root as tooltip;
- inside a group, by its state:
  - loading → a progress indicator "Loading…";
  - a git error → its message in an ErrorMessage, in that group only;
  - no changes → "No uncommitted changes";
  - changes → a file list "Changed files of <name>".
- one diff area below all the groups.

A file list:
- drawn by the open-source list component, with the group "Staged", then the group "Unstaged" (each a group named after its title, with the title as header); a group with no entries is not shown.
- each entry as an option, a dense row of ListStyles (`.list-row`, 34 px high, 44 px in the phone layout), with its hover: the path in mono, then the kind label "Added", "Modified", "Deleted", "Renamed" or "Untracked". A rename shows "<old path> → <new path>". The full path text is the tooltip.
- a file with staged and unstaged changes appears in both groups.

The diff area, after a click:
- while loading → a progress indicator "Loading…";
- loaded → the DiffView of that file in that group, read from the root of its repository;
- error → its message in an ErrorMessage.

Every colour comes from the theme tokens, so the tab follows the light and the dark theme.

Actions:
- click on an entry, or Enter or Space on the focused entry → it becomes the only selected one of the whole tab (`aria-selected`, the active look of ListStyles) and its diff loads. The arrow keys move the focus between the entries of one list.
- click on the selected entry → it stays selected.

After a refresh (new states):
- the repository of the selection is still in the list and its changes hold an entry with the same group and path → that entry stays selected; when its repository has a new list, its diff loads again ("Loading…", then the new diff);
- else → the selection and the diff close, and stay closed.

## Rules and invariants

- The selection is keyed by repository root, group and path: the same path in two repositories are two entries.

## Dependencies

- useFileDiff, DiffView, repositoryColor
- ErrorMessage, ProgressIndicator, ListStyles (module app)
- react-aria-components (npm): ListBox, with one section per group

## Requirements served

- `plan-git_graph/REQ-1`, `plan-git_graph/REQ-2`, `plan-git_graph/REQ-3`, `plan-git_graph/REQ-4`
- `plan-git_explorer/REQ-9`, `plan-git_explorer/REQ-10`, `plan-git_explorer/REQ-11`, `plan-git_explorer/REQ-12`, `plan-git_explorer/REQ-26`
- `plan-multi_repo_workspace/REQ-14`, `plan-multi_repo_workspace/REQ-15`, `plan-multi_repo_workspace/REQ-16`, `plan-multi_repo_workspace/REQ-17`, `plan-multi_repo_workspace/REQ-18`, `plan-multi_repo_workspace/REQ-19`, `plan-multi_repo_workspace/REQ-20`, `plan-multi_repo_workspace/REQ-29`
- `plan-dark_blue_theme/REQ-47`
- `plan-unified_ui/REQ-61`, `plan-unified_ui/REQ-89`
