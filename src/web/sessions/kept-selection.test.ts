// @vitest-environment jsdom
import { Terminal } from '@xterm/xterm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resizeWithSelection } from './kept-selection';

let terminal: Terminal;

beforeEach(() => {
  // What xterm.js needs to open in jsdom, which has neither.
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

afterEach(() => {
  terminal.dispose();
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function open(cols: number, rows: number, lines: string[], scrollback = 100): Promise<void> {
  terminal = new Terminal({ cols, rows, scrollback, allowProposedApi: true });
  const element = document.createElement('div');
  document.body.append(element);
  terminal.open(element);
  await new Promise<void>((resolve) => terminal.write(lines.join('\r\n'), resolve));
}

const rowTexts = () => Array.from({ length: terminal.buffer.active.length }, (_, row) => terminal.buffer.active.getLine(row)!.translateToString(true));
const numbered = (count: number) => Array.from({ length: count }, (_, index) => `row ${index + 1}`);

/** The place of the selection must be the place of the text too, not only the same letters. */
function expectSelected(text: string, start: { x: number; y: number }, end: { x: number; y: number }): void {
  expect(terminal.getSelection()).toBe(text);
  expect(terminal.getSelectionPosition()).toEqual({ start, end });
}

// plan-unified_ui/REQ-55, REQ-92, KeptSelection "Contract"
describe('resizeWithSelection', () => {
  it('keeps the selection when the terminal gets fewer rows, and when it gets them back', async () => {
    await open(40, 10, [...numbered(20), 'an error here', ...numbered(5)]);
    terminal.select(3, 20, 5);
    expectSelected('error', { x: 3, y: 20 }, { x: 8, y: 20 });

    resizeWithSelection(terminal, 40, 7);
    expect(terminal.rows).toBe(7);
    expectSelected('error', { x: 3, y: 20 }, { x: 8, y: 20 });

    resizeWithSelection(terminal, 40, 10);
    expectSelected('error', { x: 3, y: 20 }, { x: 8, y: 20 });
  });

  it('follows the text over two rows when the line wraps, and back to one row', async () => {
    await open(40, 10, ['x'.repeat(30), 'aaaaaaaaaaaaaaaaaaerror tail', 'end']);
    terminal.select(18, 1, 5);
    expect(terminal.getSelection()).toBe('error');

    resizeWithSelection(terminal, 20, 10);
    expect(rowTexts().slice(0, 4)).toEqual(['x'.repeat(20), 'x'.repeat(10), 'aaaaaaaaaaaaaaaaaaer', 'ror tail']);
    expectSelected('error', { x: 18, y: 2 }, { x: 3, y: 3 });

    resizeWithSelection(terminal, 40, 10);
    expectSelected('error', { x: 18, y: 1 }, { x: 23, y: 1 });
  });

  it('counts a wide character that does not fit at the end of a row', async () => {
    await open(40, 10, ['aaaaaaaaa世error tail', 'end']);
    terminal.select(11, 0, 5);
    expect(terminal.getSelection()).toBe('error');

    // Ten columns: the wide character leaves the last cell of the first row empty.
    resizeWithSelection(terminal, 10, 10);
    expect(rowTexts().slice(0, 2)).toEqual(['aaaaaaaaa', '世error ta']);
    expectSelected('error', { x: 2, y: 1 }, { x: 7, y: 1 });

    resizeWithSelection(terminal, 40, 10);
    expectSelected('error', { x: 11, y: 0 }, { x: 16, y: 0 });
  });

  it('keeps a selected wide character whole', async () => {
    await open(40, 10, ['aaaaaaaaa世界 tail', 'end']);
    terminal.select(9, 0, 4);
    expect(terminal.getSelection()).toBe('世界');
    resizeWithSelection(terminal, 10, 10);
    expectSelected('世界', { x: 0, y: 1 }, { x: 4, y: 1 });
  });

  it('follows its row when older rows leave the scrollback', async () => {
    await open(40, 4, [...numbered(3), 'w'.repeat(40), 'an error here', 'a', 'b', 'c'], 4);
    terminal.select(3, 4, 5);
    expect(terminal.getSelection()).toBe('error');
    resizeWithSelection(terminal, 20, 4);
    expect(rowTexts(), 'the oldest row left').not.toContain('row 1');
    const row = rowTexts().indexOf('an error here');
    expect(row).toBeGreaterThanOrEqual(0);
    expectSelected('error', { x: 3, y: row }, { x: 8, y: row });
  });

  const SIZES = [
    ['fewer columns', 20, 4],
    ['fewer columns and rows', 20, 3],
  ] as const;

  it.each(SIZES)('selects nothing when its own row leaves the scrollback: %s', async (_name, cols, rows) => {
    await open(40, 4, ['an error here', 'w'.repeat(40), 'w'.repeat(40), 'w'.repeat(40), ...numbered(4)], 4);
    terminal.select(3, 0, 5);
    expect(terminal.getSelection()).toBe('error');
    resizeWithSelection(terminal, cols, rows);
    expect(rowTexts()).not.toContain('an error here');
    expect(terminal.getSelection()).toBe('');
    expect(terminal.hasSelection()).toBe(false);
  });

  it.each(SIZES)('selects nothing when the resize cuts the selected text of the cursor line: %s', async (_name, cols, rows) => {
    await open(40, 4, ['first', `${'x'.repeat(24)} error`]);
    terminal.select(25, 1, 5);
    expect(terminal.getSelection()).toBe('error');
    resizeWithSelection(terminal, cols, rows);
    expect(rowTexts().join('')).not.toContain('error');
    expect(terminal.getSelection()).toBe('');
    expect(terminal.hasSelection()).toBe(false);
  });

  it('selects nothing when nothing was selected', async () => {
    await open(40, 10, numbered(20));
    resizeWithSelection(terminal, 20, 5);
    expect([terminal.cols, terminal.rows]).toEqual([20, 5]);
    expect(terminal.hasSelection()).toBe(false);
  });

  it('changes nothing at the same size', async () => {
    await open(40, 10, ['an error here']);
    terminal.select(3, 0, 5);
    resizeWithSelection(terminal, 40, 10);
    expectSelected('error', { x: 3, y: 0 }, { x: 8, y: 0 });
  });
});
