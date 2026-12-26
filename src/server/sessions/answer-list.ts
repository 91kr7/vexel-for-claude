const RULE = /^[╭╰┌└]?[─━]{3,}/;
const PROMPT_TOP = /^[╭┌]?[─━]{3,}/;
const CUT_PROMPT_TOP = /^[─━]{3,} ↑ \d+ more /;
const PANEL_BORDER = /^▔{3,}/;
const MARKER = /^[❯›>](?:\s|$)/;
const OPTION = /^(?:[❯›>]\s*)?\d{1,2}[.)]\s/;
const CHOSEN_OPTION = /^[❯›>]\s*\d{1,2}[.)]\s/;
const HINT = /\b(?:esc to (?:cancel|close|go back)|enter to (?:confirm|select|submit)|ctrl\+o to toggle)\b/i;

const withoutFrame = (row: string): string => row.replace(/^[\s│┃]+/, '').trimEnd();
const holdsHint = (rows: string[]): boolean => HINT.test(rows.join(' ').replace(/\s+/g, ' '));

/** Whether the rows of a screen show a list of answers or a panel of Claude Code, and not its prompt. */
export function showsAnswerList(screen: readonly string[]): boolean {
  const rows = screen.map(withoutFrame);
  const promptTop = rows.findLastIndex((row, index) => CUT_PROMPT_TOP.test(row) || (PROMPT_TOP.test(row) && MARKER.test(rows[index + 1] ?? '')));
  if (promptTop !== -1) {
    // A text typed in the prompt can look like a list: only what is under the prompt counts.
    const lastRule = rows.findLastIndex((row) => RULE.test(row));
    if (lastRule > promptTop) return holdsHint(rows.slice(lastRule + 1));
    return CHOSEN_OPTION.test(rows[promptTop + 1] ?? '') && holdsHint(rows.filter((row) => row !== '').slice(-2));
  }
  if (rows.some((row) => PANEL_BORDER.test(row))) return true;
  const options = rows.filter((row) => OPTION.test(row));
  return (options.length > 1 && options.some((row) => CHOSEN_OPTION.test(row))) || holdsHint(rows);
}

const OPTION_START = /^([\s│┃]*(?:[❯›>]\s*)?)(\d)[.)]\s+(.*)$/;

export interface AnswerList {
  /** What is on screen, without the choice of the moment and the line breaks: another request gives another text. */
  text: string;
  /** Text of each option from number 1 up to the highest number on screen. Empty for one that is not on screen. */
  options: string[];
}

/** The numbered options on the screen. `undefined` when the screen shows no list of answers. */
export function readAnswerList(screen: readonly string[]): AnswerList | undefined {
  if (!showsAnswerList(screen)) return undefined;
  const found = new Map<number, string>();
  let first = screen.length;
  // The list is the last thing on the screen: from its last option up, each number is one less.
  for (let row = screen.length - 1; row >= 0; row--) {
    const match = OPTION_START.exec(screen[row] ?? '');
    const number = Number(match?.[2]);
    if (!match || number < 1 || (found.size > 0 && number !== Math.min(...found.keys()) - 1)) continue;
    found.set(number, optionText(screen, row, match));
    first = row;
    if (number === 1) break;
  }
  const options = Array.from({ length: Math.max(0, ...found.keys()) }, (_, index) => found.get(index + 1) ?? '');
  const rule = screen.findLastIndex((row, index) => index < first && RULE.test(withoutFrame(row)));
  const text = screen.slice(rule + 1).join('').replace(/[\s❯›>]/g, '');
  return { text, options };
}

/** An option goes on in the next rows when they start further right than its number. */
function optionText(screen: readonly string[], row: number, match: RegExpExecArray): string {
  const [, before = '', , start = ''] = match;
  const parts = [start];
  for (const next of screen.slice(row + 1)) {
    const text = withoutFrame(next);
    if (text === '' || OPTION_START.test(next) || next.length - next.replace(/^[\s│┃]+/, '').length <= before.length) break;
    parts.push(text);
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}
