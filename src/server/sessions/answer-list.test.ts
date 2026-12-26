// Tests of plan-unified_ui, batch phone-writing: the answer-list spec, on invented screens in the shape of the real ones.
import { describe, expect, it } from 'vitest';
import { readAnswerList, showsAnswerList } from './answer-list.js';

const WIDE = { cols: 100, rows: 40 };
const LOW = { cols: 40, rows: 11 };
type Size = typeof WIDE;

const rule = ({ cols }: Size) => '─'.repeat(cols);
const border = ({ cols }: Size) => '▔'.repeat(cols);

/** The visible rows: the last ones of the output, the rest of the screen empty. */
const screen = (size: Size, ...rows: string[]) => [...rows, ...Array<string>(size.rows).fill('')].slice(0, Math.max(rows.length, size.rows)).slice(-size.rows);
const cut = (size: Size, ...rows: string[]) => rows.slice(-size.rows);

const OLD_MESSAGE = ['❯ 1. one', '  2. two', '⏺ Done.'];
const prompt = (size: Size, ...text: string[]) => [...OLD_MESSAGE, rule(size), ...text, rule(size), '  ⏵⏵ auto mode on'];

const permission = (size: Size, options: string[], hint = ' tab to amend · esc to cancel') => [
  ...OLD_MESSAGE,
  rule(size),
  ' Bash command',
  ' echo hello > notes.txt',
  '',
  ' Do you want to proceed?',
  ...options,
  '',
  hint,
];

const TWO = [' ❯ 1. Yes', '   2. No'];
const THREE_WIDE = [
  ' ❯ 1. Yes',
  '   2. Yes, and switch to accept edits (auto-approve file edits and common file commands) for this',
  '      session (shift+tab)',
  '   3. No',
];
const THREE_LOW = [' ❯ 1. Yes', '   2. Yes, and switch to accept edits', '      (auto-approve file edits and', '      common file commands) for this', '      session (shift+tab)', '   3. No'];
const FOUR = [' ❯ 1. Yes', '   2. Yes, and always allow access to', '      this folder', '   3. Yes, and switch to auto mode', '   4. No'];
const ACCEPT_EDITS = 'Yes, and switch to accept edits (auto-approve file edits and common file commands) for this session (shift+tab)';
const FOUR_TEXTS = ['Yes', 'Yes, and always allow access to this folder', 'Yes, and switch to auto mode', 'No'];

describe('a list of answers', () => {
  // plan-unified_ui/REQ-67, REQ-71
  it.each<[string, string[], string[]]>([
    ['two options at 100×40', screen(WIDE, ...permission(WIDE, TWO)), ['Yes', 'No']],
    ['two options at 40×11', cut(LOW, ...permission(LOW, TWO)), ['Yes', 'No']],
    ['three options at 100×40, one on two rows', screen(WIDE, ...permission(WIDE, THREE_WIDE)), ['Yes', ACCEPT_EDITS, 'No']],
    ['three options at 40×11, one on four rows', cut(LOW, ...permission(LOW, THREE_LOW)), ['Yes', ACCEPT_EDITS, 'No']],
    ['four options at 100×40', screen(WIDE, ...permission(WIDE, FOUR)), FOUR_TEXTS],
    ['four options at 40×11', cut(LOW, ...permission(LOW, FOUR)), FOUR_TEXTS],
    ['the choice on another option', screen(WIDE, ...permission(WIDE, ['   1. Yes', ' ❯ 2. No'])), ['Yes', 'No']],
  ])('shows, and gives the text of each option: %s', (_name, rows, options) => {
    expect(showsAnswerList(rows)).toBe(true);
    expect(readAnswerList(rows)?.options).toEqual(options);
  });

  // plan-unified_ui/REQ-71: the hint of a narrow screen can be broken, and a low one can hold a part of the list
  it.each<[string, string[]]>([
    ['a question', screen(WIDE, rule(WIDE), '  Ask · Colour', '  Which colour do you want?', '  ❯ 1. Red', '       A warm one.', '    2. Blue', '  ↑/↓ to navigate · enter to select · esc to cancel')],
    ['a question with one option on screen', cut(LOW, rule(LOW), '  Ask · Fruit', '  ❯ 1. Apple', '  +4 more options', '  enter to select · esc to cancel')],
    ['the last step of several questions', screen(WIDE, rule(WIDE), '  Colour:  Red', '  ❯ 1. Submit answers', '    2. Cancel', '  enter to select · esc to cancel')],
    ['a hint broken over two rows', cut(LOW, rule(LOW), '  ▸ One', '  ↑/↓ to navigate · enter', '  to select · esc to', '  cancel')],
    ['a hint in capitals', cut(LOW, rule(LOW), '  Continue?', '  Press Enter to confirm · Esc to cancel')],
    ['numbered options with no hint', cut(LOW, ' Do you trust this folder?', ' ❯ 1. Yes, I trust it', '   2. No, exit')],
    ['a plan to approve', screen(WIDE, border(WIDE), '   Ready to code?', '   ❯ 1. Yes, and use auto mode', '     2. Tell Claude what to change', '   ctrl+g to edit in Vim · esc to cancel')],
    ['a panel with only its border on a low screen', cut(LOW, border(LOW), '  Help  General   Commands', '  Claude understands your codebase,', '  Shortcuts')],
    ['a panel with a hint and no border', cut(LOW, '  Resume session', '  ⌕ type to search', '  esc to close')],
  ])('shows: %s', (_name, rows) => {
    expect(showsAnswerList(rows)).toBe(true);
  });

  // answer-list, `options`: a number that is not on screen has an empty text, and a panel without numbers has none
  it('gives empty texts for the options out of view, and no option for a panel', () => {
    expect(readAnswerList(cut(LOW, '   2. Second', ' ❯ 3. No', '', ' tab to amend · esc to cancel'))?.options).toEqual(['', 'Second', 'No']);
    expect(readAnswerList(cut(LOW, border(LOW), '  Help', '  esc to close'))?.options).toEqual([]);
  });

  // plan-unified_ui/REQ-68: a numbered text above the list gives no key
  it('reads only the last list of the screen', () => {
    const rows = screen(WIDE, '❯ Do this:', '  1. one', '  2. two', '  3. three', '  4. four', '  5. five', ...permission(WIDE, TWO));
    expect(readAnswerList(rows)?.options).toEqual(['Yes', 'No']);
  });

  // answer-list, `text`: tells one request from another
  it('keeps its text when the choice moves, and changes it for another request', () => {
    const textOf = (rows: string[]) => readAnswerList(rows)?.text;
    const first = textOf(screen(WIDE, ...permission(WIDE, TWO)));
    expect(textOf(screen(WIDE, ...permission(WIDE, ['   1. Yes', ' ❯ 2. No'])))).toBe(first);
    expect(textOf(screen(WIDE, ...permission(WIDE, TWO).map((row) => row.replace('notes.txt', 'other.txt'))))).not.toBe(first);
  });
});

describe('no list of answers', () => {
  // plan-unified_ui/REQ-71: a text in the prompt, or above it, never holds a message
  it.each<[string, string[]]>([
    ['an empty prompt', screen(WIDE, ...prompt(WIDE, '❯ '))],
    ['an empty prompt on a low screen', cut(LOW, ...prompt(LOW, '❯ '))],
    ['a numbered text in the prompt', screen(WIDE, ...prompt(WIDE, '❯ 1. one', '  2. two', '  3. three'))],
    ['a hint in the prompt', screen(WIDE, ...prompt(WIDE, '❯ press enter to confirm, esc to cancel'))],
    ['a text taller than the screen', cut(LOW, ...prompt(LOW, '❯ 1. one', ...Array.from({ length: 14 }, (_, n) => `  ${n + 2}. more`)).slice(0, -2))],
    ['a long text with its first rows out of the prompt', cut(LOW, '─── ↑ 8 more ───', '❯ 9. nine', '  10. ten', rule(LOW), '  ⏵⏵ auto mode on')],
    ['an empty screen', screen(WIDE)],
    ['plain output', screen(WIDE, 'Tests: 12 passed', '1. first', '2. second')],
  ])('%s', (_name, rows) => {
    expect(showsAnswerList(rows)).toBe(false);
    expect(readAnswerList(rows)).toBeUndefined();
  });

  // answer-list, contract: a hint under the lower rule of the prompt belongs to Claude Code, not to the text
  it('a hint under the prompt still counts as a panel', () => {
    expect(showsAnswerList(screen(WIDE, rule(WIDE), '❯ ', rule(WIDE), '  3 agents · esc to close'))).toBe(true);
  });
});
