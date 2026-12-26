import { SerializeAddon } from '@xterm/addon-serialize';
import xtermHeadless from '@xterm/headless';
import { describe, expect, it } from 'vitest';
import { snapshotForAnyHeight } from './snapshot-replay';

const COLS = 40;

async function terminalWith(rows: number, data: string) {
  const terminal = new xtermHeadless.Terminal({ cols: COLS, rows, scrollback: 1_000, allowProposedApi: true });
  const serializer = new SerializeAddon();
  terminal.loadAddon(serializer);
  await new Promise<void>((resolve) => terminal.write(data, resolve));
  const buffer = terminal.buffer.active;
  const lines = Array.from({ length: buffer.length }, (_, row) => buffer.getLine(row)?.translateToString(true) ?? '');
  return { lines, cursorRow: buffer.baseY + buffer.cursorY, cursorColumn: buffer.cursorX, snapshot: serializer.serialize() };
}

const rowsOfText = (count: number) => Array.from({ length: count }, (_, row) => `\x1b[3${(row % 7) + 1}mrow ${row + 1}\x1b[0m`).join('\r\n');
const namesOf = (count: number) => Array.from({ length: count }, (_, row) => `row ${row + 1}`);

// The snapshots of a session of 30 rows, as the server makes them.
const snapshotOf = async (data: string) => (await terminalWith(30, data)).snapshot;
const blankRowsBelow = (count: number, blank: number) => `${rowsOfText(count)}${'\r\n'.repeat(blank)}`;

describe('snapshotForAnyHeight', () => {
  // plan-unified_ui/REQ-92, SnapshotReplay "Contract": enough rows → the same screen, colours and cursor place
  it.each([
    ['text that ends on the last row', rowsOfText(30)],
    ['the cursor below blank rows', blankRowsBelow(5, 20)],
    ['the alternate screen with the cursor below blank rows', `\x1b[?1049h\x1b[H${blankRowsBelow(5, 20)}`],
  ])('in a terminal of 30 rows gives the same screen: %s', async (_name, data) => {
    const snapshot = await snapshotOf(data);
    const replayed = await terminalWith(30, snapshotForAnyHeight(snapshot));
    expect(replayed).toEqual(await terminalWith(30, snapshot));
    expect(replayed.lines.filter((line) => line !== '')).toEqual(namesOf(data === rowsOfText(30) ? 30 : 5));
  });

  // The fault: a terminal of 10 rows lost the last text row, because the next output was drawn over it
  it.each([
    ['text that ends on the last row', rowsOfText(30), 30],
    ['few rows, the cursor below blank rows', blankRowsBelow(5, 20), 5],
    ['more rows than the terminal, the cursor below blank rows', blankRowsBelow(15, 6), 15],
  ])('in a terminal of 10 rows keeps every text row when the output goes on: %s', async (_name, data, count) => {
    const snapshot = await snapshotOf(data);
    const { lines } = await terminalWith(10, `${snapshotForAnyHeight(snapshot)}\r\nREADY`);
    expect(lines.filter((line) => line !== '')).toEqual([...namesOf(count), 'READY']);
  });

  // SnapshotReplay "Contract": in a lower terminal the cursor is N rows below the text
  it.each([
    ['normal screen', ''],
    ['alternate screen', '\x1b[?1049h\x1b[H'],
  ])('in a terminal of 10 rows puts the cursor as far below the text as the session has it: %s', async (_name, screen) => {
    const snapshot = await snapshotOf(`${screen}${blankRowsBelow(15, 6)}`);
    const { lines, cursorRow } = await terminalWith(10, `${snapshotForAnyHeight(snapshot)}READY`);
    expect(cursorRow - lines.indexOf('row 15')).toBe(6);
    expect(lines[cursorRow]).toBe('READY');
  });

  // SnapshotReplay "Contract": no move down → unchanged
  it('leaves a snapshot with no move down as it is', async () => {
    const snapshot = await snapshotOf(rowsOfText(30));
    expect(snapshotForAnyHeight(snapshot)).toBe(snapshot);
  });
});
