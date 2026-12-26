import type { IBuffer, Terminal } from '@xterm/xterm';

interface Character {
  column: number;
  row: number;
  width: number;
}

/** The characters of the text line that starts at `firstRow`, in all its wrapped rows. */
function charactersOf(buffer: IBuffer, firstRow: number): Character[] {
  const characters: Character[] = [];
  for (let row = firstRow; ; row++) {
    const line = buffer.getLine(row);
    if (!line) return characters;
    const wraps = buffer.getLine(row + 1)?.isWrapped === true;
    for (let column = 0; column < line.length; column++) {
      const cell = line.getCell(column);
      const width = cell?.getWidth() ?? 0;
      // A wide character that did not fit leaves the last cell of a wrapped row empty.
      const filler = wraps && column === line.length - 1 && cell?.getCode() === 0;
      if (width > 0 && !filler) characters.push({ column, row, width });
    }
    if (!wraps) return characters;
  }
}

/** Resizes the terminal and selects the same text again: xterm.js drops the selection, or leaves it on the old cells. */
export function resizeWithSelection(terminal: Terminal, cols: number, rows: number): void {
  const buffer = terminal.buffer.active;
  const selection = terminal.getSelectionPosition();
  if (!selection || (cols === terminal.cols && rows === terminal.rows)) {
    terminal.resize(cols, rows);
    return;
  }
  const { start, end } = selection;
  let firstRow = start.y;
  while (firstRow > 0 && buffer.getLine(firstRow)?.isWrapped) firstRow--;
  const isBefore = (character: Character, position: { x: number; y: number }) =>
    character.row < position.y || (character.row === position.y && character.column < position.x);
  const characters = charactersOf(buffer, firstRow);
  const first = characters.filter((character) => isBefore(character, start)).length;
  const last = characters.filter((character) => isBefore(character, end)).length - 1;

  // A marker follows its row when rows are wrapped again or leave the scrollback.
  const marker = terminal.registerMarker(firstRow - buffer.baseY - buffer.cursorY);
  terminal.resize(cols, rows);
  const moved = marker.isDisposed ? [] : charactersOf(buffer, marker.line);
  marker.dispose();
  const from = moved[first];
  const to = moved[last];
  if (!from || !to) {
    terminal.clearSelection();
    return;
  }
  terminal.select(from.column, from.row, (to.row - from.row) * terminal.cols + to.column + to.width - from.column);
}
