#!/usr/bin/env node
// Stand-in for the Claude Code CLI in tests. It reports what it received and never calls Claude.
//
// On start it prints its cwd, arguments, terminal variables and size.
// Every input chunk is echoed as `IN:<hex>`; every line ended by Enter as `LINE:<text>`.
// Line commands: STREAM (5 chunks, 1 s apart), ASK (waits for one key, then ANSWER:<key>),
// COUNT (400 numbered lines, 5 ms apart), LINKS (web addresses and OSC 8 hyperlinks, see printLinks),
// PASTE (turns bracketed paste mode on, then prints PASTE-ON), COLOURS (coloured rows, see printColours),
// MODE <n> (turns the terminal mode <n> on, then prints MODE-ON <n>), MENU (PermissionRequest with 3 options: the arrows move, Enter
// prints CHOICE:<n> and fires Stop),
// PROMPT (an input box that is drawn again at each key, see drawPrompt; Enter prints LINE:<text> and ends it),
// ROW (an empty row that the keys 1, 2 and 3 write over in place, see writeRow; Enter ends it),
// ALLOW <n> [<m> ...] (permissions with n options, one after the other, see openList), QUESTION (the same with a question of Claude),
// TRAP (a permission opens at the next paste), PANEL (a panel that shows typed text as SEARCH:<text> and that Esc closes),
// REPORTS (asks the terminal for the place of its cursor and for its background colour),
// RULER <tag> (rows as wide as the pty, see printRuler), /exit (exits with code 0), /crash <code> (exits with that code), /pid (prints PID:<pid>).
// With `--settings <file>` it runs the file's hooks like Claude Code: UserPromptSubmit for every line
// not starting with `/` or `HOOK `, plus TURN (Stop after 1.5 s), WORK (tool use, TICK<n> every 250 ms
// for 30 s, then Stop), PERM (PermissionRequest, waits for one key, then Stop) and
// `HOOK <event> [field=value ...]` (fires that single event).
// Hook events carry `session_id` = the `--resume <id>` value, `fake` without it.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const out = (text) => process.stdout.write(`${text}\r\n`);

// Before READY: a tty that is not raw yet turns the Enter of an early input into \n, and the line never runs.
process.stdin.setRawMode(true);

out('FAKE-CLI');
out(`CWD:${process.cwd()}`);
out(`ARGS:${JSON.stringify(process.argv.slice(2))}`);
out(`TERM:${process.env.TERM ?? ''}`);
out(`COLORTERM:${process.env.COLORTERM ?? ''}`);
out(`MARK:${process.env.FAKE_CLI_MARK ?? ''}`);
out(`SIZE:${process.stdout.columns}x${process.stdout.rows}`);
out('READY');

process.on('SIGWINCH', () => {
  if (rowOpen) return;
  if (list) return drawList(`WINCH:${process.stdout.columns}x${process.stdout.rows}`);
  const reportSize = () => out(`WINCH:${process.stdout.columns}x${process.stdout.rows}`);
  if (prompt === undefined) return reportSize();
  erasePrompt();
  reportSize();
  drawPrompt();
});

const settingsIndex = process.argv.indexOf('--settings');
const resumeIndex = process.argv.indexOf('--resume');
const claudeSessionId = resumeIndex > 0 ? process.argv[resumeIndex + 1] : 'fake';
const hooks = settingsIndex > 0 ? JSON.parse(readFileSync(process.argv[settingsIndex + 1], 'utf8')).hooks ?? {} : {};

function matches(matcher, target) {
  if (matcher === undefined || matcher === '' || matcher === '*') return true;
  return new RegExp(`^(?:${matcher})$`).test(target ?? '');
}

function fireHook(input) {
  const target = input.tool_name ?? input.notification_type;
  for (const group of hooks[input.hook_event_name] ?? []) {
    if (!matches(group.matcher, target)) continue;
    for (const hook of group.hooks ?? []) {
      execFileSync('sh', ['-c', hook.command], { input: JSON.stringify({ session_id: claudeSessionId, cwd: process.cwd(), ...input }) });
    }
  }
}

// Rows for the link tests. HARD is broken at the terminal width with CR LF, as Claude Code breaks long lines itself.
function printLinks() {
  const hyperlink = (address, text) => `\x1b]8;;${address}\x07${text}\x1b]8;;\x07`;
  out('WEB:see https://example.test/plain/page.');
  out('PAREN:(https://example.test/paren/x),');
  out(`SOFT:https://example.test/soft/${'a'.repeat(260)}.`);
  const hard = `HARD:https://example.test/hard/${'b'.repeat(260)}. done`;
  const columns = process.stdout.columns;
  const rows = [];
  for (let start = 0; start < hard.length; start += columns) rows.push(hard.slice(start, start + columns));
  out(rows.join('\r\n'));
  out(`OSC8:${hyperlink('https://example.test/docs/page', 'docs')} end`);
  out(`FILE:${hyperlink('file:///etc/hostname', 'secret')} end`);
  out('LINKS-DONE');
}

// Rows for the terminal colour tests: `ANSI<n>` in each of the 16 ANSI colours, then text in fixed 24-bit colours:
// PALE (pale yellow on the default background) and BAND (light grey on a light grey band).
function printColours() {
  for (let n = 0; n < 16; n++) out(`\x1b[${n < 8 ? 30 + n : 82 + n}mANSI${n}\x1b[0m`);
  out('\x1b[38;2;250;250;210mPALE\x1b[0m');
  out('\x1b[48;2;241;245;249m\x1b[38;2;203;213;225mBAND\x1b[0m');
  out('COLOURS-DONE');
}

// `<tag`, then `=` up to a `>` in the last column of the pty; the same as an input box top border (`╭tag──╮`), drawn in
// the fallback font; then the size it was printed for.
function printRuler(tag) {
  const { columns, rows } = process.stdout;
  out(`<${tag}${'='.repeat(Math.max(0, columns - tag.length - 2))}>`);
  out(`╭${tag}${'─'.repeat(Math.max(0, columns - tag.length - 2))}╮`);
  out(`RULER-DONE ${tag} ${columns}x${rows}`);
}

let prompt;
let promptRows = 0;
let promptCursorRow = 0;

// Claude Code redraws its whole input box at each key: it erases the old rows from the last one up, then writes all the
// rows and puts the cursor after the text. `>` and two spaces start the rows of the text, `───` closes the box.
function drawPrompt() {
  const width = process.stdout.columns - 3;
  const texts = prompt.match(new RegExp(`.{1,${width}}`, 'gu')) ?? [''];
  const border = '─'.repeat(process.stdout.columns);
  const rows = [border, ...texts.map((text, index) => `${index === 0 ? '> ' : '  '}${text}`), border, '  ? for shortcuts'];
  promptRows = rows.length;
  promptCursorRow = texts.length;
  process.stdout.write(`${rows.join('\r\n')}\x1b[${promptRows - 1 - promptCursorRow}A\x1b[${texts.at(-1).length + 3}G`);
}

function erasePrompt() {
  const down = promptRows - 1 - promptCursorRow;
  process.stdout.write(`\x1b[${down}B\x1b[2K${'\x1b[1A\x1b[2K'.repeat(promptRows - 1)}\x1b[G`);
}

function editPrompt(chunk) {
  erasePrompt();
  for (const ch of chunk) {
    if (ch === '\r') {
      const text = prompt;
      prompt = undefined;
      out(`LINE:${text}`);
      return;
    }
    if (ch === '\x7f') prompt = prompt.slice(0, -1);
    else if (ch >= ' ') prompt += ch;
  }
  drawPrompt();
}

let rowOpen = false;

const ROW_TEXTS = {
  1: 'ROW:see https://example.test/first/page now',
  2: 'ROW:see https://example.test/second/longer/page now',
  3: 'ROW:see a text that has no address in it any more',
};

// Between ROW-READY and ROW-END. No other row is written, so the row keeps its place.
function writeRow(chunk) {
  for (const key of chunk) {
    if (key === '\r') {
      rowOpen = false;
      return;
    }
    if (ROW_TEXTS[key]) process.stdout.write(`\x1b[2A\x1b[G\x1b[2K${ROW_TEXTS[key]}\x1b[2B\x1b[G`);
  }
}

const OPTIONS = {
  2: ['Yes', 'No'],
  3: ['Yes', 'Yes, and switch to auto mode · auto mode handles these prompts for you', 'No'],
  4: ['Yes', 'Yes, and always allow access to this folder', 'Yes, and switch to auto mode', 'No'],
};

let list;
let trap = false;
let panelOpen = false;
let panelText = '';

const clearScreen = () => process.stdout.write('\x1b[2J\x1b[H');

/** An option in the shape of Claude Code: the text goes on under itself when the pty is narrow. */
function optionRows(text, index) {
  const width = process.stdout.columns - 7;
  const rows = [''];
  for (const word of text.split(' ')) {
    if (`${rows.at(-1)} ${word}`.trim().length > width) rows.push('');
    rows.push(`${rows.pop()} ${word}`.trim());
  }
  return rows.map((row, n) => (n === 0 ? ` ${index + 1 === list.chosen ? '❯' : ' '} ${index + 1}. ${row}` : `      ${row}`));
}

// `note` goes above the list, so it is no part of it.
function drawList(note) {
  clearScreen();
  if (note) out(note);
  const rows = [
    '─'.repeat(process.stdout.columns),
    list.question ? '  Ask · Colour' : ' Bash command',
    '',
    list.question ? '  Which colour do you want?' : ' Do you want to proceed?',
    ...list.options.flatMap(optionRows),
    '',
    list.question ? '  enter to select · esc to cancel' : ' tab to amend · esc to cancel',
  ];
  process.stdout.write(rows.join('\r\n'));
}

// The list shows before its hook event, as in Claude Code. The answer prints ANSWERED:<n>, or ANSWERED:esc. "No" and Esc fire no event.
function openList(counts, question = false) {
  const [count, ...next] = counts;
  list = { options: question ? ['Red', 'Blue', 'Type something else'] : OPTIONS[count], chosen: 1, question, next };
  drawList();
  fireHook(question ? { hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion' } : { hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
}

function answerList(chunk) {
  const { options, next, question } = list;
  if (/^\x1b[[O]A$/.test(chunk)) list.chosen = Math.max(1, list.chosen - 1);
  if (/^\x1b[[O]B$/.test(chunk)) list.chosen = Math.min(options.length, list.chosen + 1);
  const digit = Number(/^\d/.exec(chunk)?.[0] ?? 0);
  const answer = chunk === '\x1b' ? 'esc' : digit >= 1 && digit <= options.length ? digit : chunk.includes('\r') ? list.chosen : undefined;
  drawList(`IN:${Buffer.from(chunk, 'utf8').toString('hex')}`);
  if (answer === undefined) return;
  list = undefined;
  clearScreen();
  out(`ANSWERED:${answer}`);
  if (answer !== 'esc' && (question || answer < options.length)) {
    fireHook({ hook_event_name: 'PostToolUse', tool_name: question ? 'AskUserQuestion' : 'Bash' });
    if (next.length === 0) fireHook({ hook_event_name: 'Stop' });
  }
  if (next.length > 0) setTimeout(() => openList(next), 200);
}

let line = '';
let onAnswer;
let menuChoice;

function runLine(text) {
  out(`LINE:${text}`);
  if (text.startsWith('HOOK ')) {
    const [name, ...fields] = text.slice(5).split(' ');
    fireHook({ hook_event_name: name, ...Object.fromEntries(fields.map((field) => field.split('='))) });
    return;
  }
  if (!text.startsWith('/')) fireHook({ hook_event_name: 'UserPromptSubmit', prompt: text });
  if (text === '/exit') {
    out('BYE');
    process.exit(0);
  } else if (text.startsWith('/crash ')) {
    process.exit(Number(text.slice('/crash '.length)));
  } else if (text === '/pid') {
    out(`PID:${process.pid}`);
  } else if (text === 'STREAM') {
    let n = 0;
    const timer = setInterval(() => {
      n += 1;
      out(`CHUNK${n}`);
      if (n === 5) clearInterval(timer);
    }, 1000);
  } else if (text === 'ASK') {
    onAnswer = () => {};
    out('PERMISSION?(y/n)');
  } else if (text === 'LINKS') {
    printLinks();
  } else if (text === 'COLOURS') {
    printColours();
  } else if (text === 'PROMPT') {
    prompt = '';
    drawPrompt();
  } else if (text === 'ROW') {
    rowOpen = true;
    out('ROW-READY');
    out('');
    out('ROW-END');
  } else if (text.startsWith('RULER ')) {
    printRuler(text.slice('RULER '.length));
  } else if (text === 'PASTE') {
    process.stdout.write('\x1b[?2004h');
    out('PASTE-ON');
  } else if (text === 'COUNT') {
    let n = 0;
    const timer = setInterval(() => {
      n += 1;
      out(`L${String(n).padStart(5, '0')}`);
      if (n === 400) {
        clearInterval(timer);
        out('COUNT-DONE');
      }
    }, 5);
  } else if (text === 'TURN') {
    setTimeout(() => {
      out('TURN-DONE');
      fireHook({ hook_event_name: 'Stop' });
    }, 1500);
  } else if (text === 'WORK') {
    fireHook({ hook_event_name: 'PreToolUse', tool_name: 'Bash' });
    let n = 0;
    const timer = setInterval(() => {
      n += 1;
      out(`TICK${n}`);
      if (n === 120) {
        clearInterval(timer);
        fireHook({ hook_event_name: 'Stop' });
      }
    }, 250);
  } else if (text.startsWith('MODE ')) {
    process.stdout.write(`\x1b[?${text.slice('MODE '.length)}h`);
    out(`MODE-ON ${text.slice('MODE '.length)}`);
  } else if (text.startsWith('ALLOW ')) {
    openList(text.slice('ALLOW '.length).split(' ').map(Number));
  } else if (text === 'QUESTION') {
    openList([3], true);
  } else if (text === 'TRAP') {
    trap = true;
    process.stdout.write('\x1b[?2004h');
    out('TRAP-ON');
  } else if (text === 'PANEL') {
    panelOpen = true;
    panelText = '';
    process.stdout.write(`${'▔'.repeat(process.stdout.columns)}\r\n  Help\r\n\r\n  esc to close`);
  } else if (text === 'REPORTS') {
    process.stdout.write('\x1b[6n\x1b]11;?\x07');
  } else if (text === 'MENU') {
    fireHook({ hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
    menuChoice = 1;
    out('MENU-READY');
  } else if (text === 'PERM') {
    fireHook({ hook_event_name: 'PermissionRequest', tool_name: 'Bash' });
    onAnswer = () => fireHook({ hook_event_name: 'Stop' });
    out('PERMISSION?(y/n)');
  }
}

process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  if (prompt !== undefined) return editPrompt(chunk);
  if (rowOpen) return writeRow(chunk);
  if (list) return answerList(chunk);
  if (panelOpen) {
    if (chunk !== '\x1b') {
      if (chunk.startsWith('\x1b')) return;
      panelText += chunk;
      process.stdout.write(`\r\x1b[2K  esc to close · SEARCH:${panelText}`);
      return;
    }
    panelOpen = false;
    clearScreen();
    out('PANEL-CLOSED');
    return;
  }
  out(`IN:${Buffer.from(chunk, 'utf8').toString('hex')}`);
  if (trap && chunk.includes('\x1b[200~')) {
    trap = false;
    return openList([3]);
  }
  if (onAnswer) {
    const answered = onAnswer;
    onAnswer = undefined;
    out(`ANSWER:${chunk}`);
    answered();
    return;
  }
  if (menuChoice !== undefined) {
    if (/^\x1b[[O]A$/.test(chunk)) menuChoice = Math.max(1, menuChoice - 1);
    else if (/^\x1b[[O]B$/.test(chunk)) menuChoice = Math.min(3, menuChoice + 1);
    else if (chunk === '\r') {
      out(`CHOICE:${menuChoice}`);
      menuChoice = undefined;
      fireHook({ hook_event_name: 'Stop' });
    }
    return;
  }
  for (const ch of chunk) {
    if (ch === '\r') {
      const text = line;
      line = '';
      runLine(text);
    } else if (ch === '\x7f') {
      line = line.slice(0, -1);
    } else if (ch >= ' ') {
      line += ch;
    }
  }
});
