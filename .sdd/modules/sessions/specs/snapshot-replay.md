---
module: sessions
component: SnapshotReplay
type: frontend service
---

# SnapshotReplay

**Purpose** → makes the snapshot of a session safe for a terminal lower than the one that wrote it.

## Contract

- `snapshotForAnyHeight(snapshot) → string` → the same snapshot, where each move of the cursor down by N rows first makes N rows with line feeds.
  - written to a terminal with enough rows → the same screen, colours and cursor place as the given snapshot.
  - written to a lower terminal → the content scrolls, the cursor is N rows below the text, and the next output overwrites no text row.
- a snapshot with no such move → unchanged.

## Rules and invariants

- Why: a cursor move never scrolls. In a lower terminal it stops on the last text row, and the next output draws over that row.

## Requirements served

- `plan-unified_ui/REQ-92`
