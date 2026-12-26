const CURSOR_DOWN = /\x1b\[(\d+)B/g;

/**
 * The session snapshot, for a terminal of any height. Its last cursor move goes down over blank rows, and a move never
 * scrolls: in a lower terminal it would stop on the last text row, and the next output would overwrite that row.
 */
export function snapshotForAnyHeight(snapshot: string): string {
  // Line feeds with no colour make the rows; the restored cursor then moves down into them.
  return snapshot.replace(CURSOR_DOWN, (move, rows: string) => `\x1b7\x1b[0m${'\n'.repeat(Number(rows))}\x1b8${move}`);
}
