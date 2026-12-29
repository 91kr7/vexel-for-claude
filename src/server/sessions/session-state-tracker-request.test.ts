// Tests of plan-unified_ui, batch phone-writing, and of plan-needs_input_signal, batch session-card-state: the open request and the
// request mark of SessionStateTracker, with a screen that the test sets.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnswerList } from './answer-list.js';
import { type ChangeCause, type HookEvent, SessionStateTracker } from './session-state-tracker.js';

const CHECK_MS = 250;
const TWO_CHECKS = 2 * CHECK_MS;
const LONG = 60_000;

const listOf = (text: string, ...options: string[]): AnswerList => ({ text, options });
const FIRST = listOf('first', 'Yes', 'Yes, and switch to auto mode', 'No');
const SECOND = listOf('second', 'Yes', 'No');

const hook = (name: string, fields: Omit<HookEvent, 'hook_event_name'> = {}): HookEvent => ({ hook_event_name: name, ...fields });
const PERMISSION = hook('PermissionRequest', { tool_name: 'Bash' });
const QUESTION = hook('PreToolUse', { tool_name: 'AskUserQuestion' });
const PROMPT_NOTICE = hook('Notification', { notification_type: 'permission_prompt' });
const DIALOG_NOTICE = hook('Notification', { notification_type: 'elicitation_dialog' });
const TOOL_DONE = hook('PostToolUse', { tool_name: 'Bash' });

let tracker: SessionStateTracker;
let shown: AnswerList | undefined;
let exit: () => void;
let causes: ChangeCause['type'][];

const request = () => tracker.get('s1')?.openRequest;
const state = () => tracker.get('s1')?.state;
const fire = (event: HookEvent) => tracker.applyHookEvent('s1', event);
const type = (data: string) => tracker.applyUserInput('s1', data);
const pass = (ms: number) => vi.advanceTimersByTime(ms);

/** A request with its list on the screen. */
function open(event = PERMISSION, list = FIRST): void {
  shown = list;
  fire(event);
}

beforeEach(() => {
  vi.useFakeTimers();
  tracker = new SessionStateTracker();
  shown = undefined;
  causes = [];
  tracker.track({ id: 's1', cwd: '/home/dev/shop', onExit: (listener) => (exit = listener), answerList: () => shown });
  tracker.onChange((_summary, cause) => causes.push(cause.type));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('a request opens', () => {
  // plan-unified_ui/REQ-67, REQ-71
  it.each<[string, HookEvent, 'permission' | 'question']>([
    ['PermissionRequest', PERMISSION, 'permission'],
    ['PermissionRequest of AskUserQuestion', hook('PermissionRequest', { tool_name: 'AskUserQuestion' }), 'question'],
    ['PreToolUse of AskUserQuestion', QUESTION, 'question'],
    ['permission_prompt', PROMPT_NOTICE, 'permission'],
    ['elicitation_dialog', DIALOG_NOTICE, 'question'],
  ])('on %s, with its kind, and only a permission has options', (_name, event, kind) => {
    open(event);
    expect(request()).toEqual({ kind, list: expect.any(Number) as number, options: kind === 'permission' ? FIRST.options : [] });
    expect(state()).toBe('needs_input');
  });

  // plan-unified_ui/REQ-71
  it.each([hook('UserPromptSubmit', { prompt: 'hi' }), hook('PreToolUse', { tool_name: 'Bash' }), TOOL_DONE, hook('Stop'), hook('Notification', { notification_type: 'idle_prompt' })])(
    'not on $hook_event_name $notification_type',
    (event) => {
      fire(event);
      pass(LONG);
      expect(request()).toBeUndefined();
    },
  );

  // plan-unified_ui/REQ-67: the list can be drawn after the event
  it('reads the options when the list shows later, and notifies them', () => {
    fire(PERMISSION);
    expect(request()?.options).toEqual([]);
    causes = [];
    shown = FIRST;
    pass(CHECK_MS);
    expect(request()?.options).toEqual(FIRST.options);
    expect(causes).toEqual(['request']);
  });

  // plan-unified_ui/REQ-71: the notification of an open request changes nothing in it
  it('once: permission_prompt keeps the request that is open', () => {
    open(QUESTION);
    const before = request();
    fire(PROMPT_NOTICE);
    expect(request()).toEqual(before);
  });
});

describe('a request closes', () => {
  // plan-unified_ui/REQ-67, REQ-71, REQ-72: "No" gives no event, so the state stays and only the request ends
  it.each<[string, string, string]>([
    ['the digit of "No"', '3', 'needs_input'],
    ['Enter on an option', '\r', 'needs_input'],
    ['Esc', '\x1b', 'idle'],
    ['Ctrl+C', '\x03', 'idle'],
  ])('after %s, once two checks in a row show no list', (_name, data, stateAfter) => {
    open();
    type(data);
    pass(CHECK_MS);
    expect(request(), 'the list is still on the screen').toBeDefined();
    shown = undefined;
    causes = [];
    pass(CHECK_MS);
    expect(request(), 'one check is not enough').toBeDefined();
    pass(CHECK_MS);
    expect(request()).toBeUndefined();
    expect(state()).toBe(stateAfter);
    expect(causes).toEqual(['request']);
    expect(vi.getTimerCount(), 'no check goes on').toBe(0);
  });

  // plan-unified_ui/REQ-67, REQ-71
  it.each([TOOL_DONE, hook('Stop'), hook('UserPromptSubmit', { prompt: 'go on' })])('after $hook_event_name with no list on the screen', (event) => {
    open();
    fire(event);
    shown = undefined;
    pass(TWO_CHECKS);
    expect(request()).toBeUndefined();
  });

  // plan-needs_input_signal/REQ-12: the state still lasts, so the card must not fall back to another text
  it('and leaves the request kind while the session still needs input', () => {
    open(hook('PermissionRequest', { tool_name: 'AskUserQuestion' }));
    type('\r');
    shown = undefined;
    pass(TWO_CHECKS);
    expect(request()).toBeUndefined();
    expect(state()).toBe('needs_input');
    expect(tracker.get('s1')?.requestKind).toBe('question');
  });

  // plan-unified_ui/REQ-71
  it('at once when the process ends', () => {
    open();
    exit();
    expect(request()).toBeUndefined();
    expect(state()).toBe('ended');
    expect(vi.getTimerCount()).toBe(0);
  });

  // session-state-tracker, "without answerList"
  it('at once for a session with no screen', () => {
    tracker.track({ id: 's2', cwd: '/home/dev/shop', onExit: () => undefined });
    tracker.applyHookEvent('s2', PERMISSION);
    expect(tracker.get('s2')?.openRequest).toMatchObject({ kind: 'permission', options: [] });
    tracker.applyUserInput('s2', '1');
    expect(tracker.get('s2')?.openRequest).toBeUndefined();
  });
});

describe('a request stays open', () => {
  // plan-unified_ui/REQ-71: none of these answers, also when the list cannot be read
  it.each<[string, string]>([
    ['arrow keys', '\x1b[B'],
    ['arrow keys in application mode', '\x1bOA'],
    ['pasted digits and line ends', '\x1b[200~1 file\r2 files\r\x1b[201~'],
    ['a letter', 'y'],
    ['Tab', '\t'],
    ['a cursor report of the terminal', '\x1b[12;40R'],
    ['a focus report of the terminal', '\x1b[I'],
    ['a colour report of the terminal', '\x1b]11;rgb:1111/2222/3333\x1b\\'],
  ])('after %s', (_name, data) => {
    open();
    type(data);
    shown = undefined;
    pass(LONG);
    expect(request()).toBeDefined();
  });

  // plan-unified_ui/REQ-68, REQ-71
  it('after a digit that has no option, with the same list', () => {
    open();
    const before = request();
    type('9');
    pass(LONG);
    expect(request()).toEqual(before);
  });

  // plan-unified_ui/REQ-71: a screen that is drawn again
  it('when only one check misses the list', () => {
    open();
    type('2');
    shown = undefined;
    pass(CHECK_MS);
    shown = FIRST;
    pass(LONG);
    expect(request()).toBeDefined();
  });

  // plan-unified_ui/REQ-68, REQ-71
  it('for a second permission right after the first, with another list value', () => {
    open();
    const first = request()!;
    type('1');
    fire(TOOL_DONE);
    shown = undefined;
    pass(CHECK_MS);
    shown = SECOND;
    fire(PERMISSION);
    pass(LONG);
    expect(request()).toMatchObject({ kind: 'permission', options: SECOND.options });
    expect(request()!.list).toBeGreaterThan(first.list);
  });

  // plan-unified_ui/REQ-71: several questions give one event only
  it('for the second question of the same event, until the last one has its answer', () => {
    open(QUESTION);
    type('1');
    shown = SECOND;
    pass(LONG);
    expect(request()).toMatchObject({ kind: 'question', options: [] });
    type('\r');
    shown = undefined;
    pass(TWO_CHECKS);
    expect(request()).toBeUndefined();
  });
});

describe('the list value', () => {
  // plan-unified_ui/REQ-68: two requests never share a value, also with the same options
  it('grows for a new request, for another list and for a list that comes back', () => {
    open();
    const values = [request()!.list];
    fire(PERMISSION);
    values.push(request()!.list);
    shown = SECOND;
    pass(CHECK_MS);
    values.push(request()!.list);
    shown = undefined;
    pass(CHECK_MS);
    shown = SECOND;
    pass(CHECK_MS);
    values.push(request()!.list);
    expect(new Set(values).size).toBe(4);
    expect(values).toEqual([...values].sort((a, b) => a - b));
  });
});

describe('a late notification', () => {
  // plan-unified_ui/REQ-71: permission_prompt comes 6 s after the event and can speak of a closed request
  it.each([PROMPT_NOTICE, DIALOG_NOTICE])('$notification_type opens nothing after an answer, unless a list is on the screen', (notice) => {
    open();
    type('3');
    shown = undefined;
    pass(TWO_CHECKS);
    fire(notice);
    expect(request()).toBeUndefined();
    shown = SECOND;
    fire(notice);
    expect(request()).toBeDefined();
  });

  // session-state-tracker, "until the next PreToolUse or UserPromptSubmit"
  it.each([hook('PreToolUse', { tool_name: 'Bash' }), hook('UserPromptSubmit', { prompt: 'go' })])('opens a request again after $hook_event_name', (event) => {
    open();
    type('3');
    shown = undefined;
    pass(TWO_CHECKS);
    fire(event);
    fire(PROMPT_NOTICE);
    expect(request()).toMatchObject({ kind: 'permission' });
  });
});

describe('the request mark', () => {
  const mark = () => tracker.get('s1')?.requestMark;
  const permissionFor = (tool: string) => hook('PermissionRequest', { tool_name: tool });
  const toolStarts = hook('PreToolUse', { tool_name: 'Bash' });
  const message = hook('UserPromptSubmit', { prompt: 'go on' });

  // plan-needs_input_signal/REQ-5, REQ-6: each letter is one request, `-` is a state other than needs_input
  it.each<[string, HookEvent[], string]>([
    ['two permissions with no other state between them', [permissionFor('Bash'), permissionFor('Bash')], 'ab'],
    ['a permission and its late notification', [PERMISSION, PROMPT_NOTICE], 'aa'],
    ['a late notification after the answer', [PERMISSION, TOOL_DONE, PROMPT_NOTICE], 'a-a'],
    ['a notification alone, for one tool and then for another', [toolStarts, PROMPT_NOTICE, toolStarts, PROMPT_NOTICE], '-a-b'],
    ['a notification alone after a new message', [PERMISSION, message, PROMPT_NOTICE], 'a-b'],
    ['a question with its permission and its notification', [QUESTION, permissionFor('AskUserQuestion'), PROMPT_NOTICE], 'aaa'],
    ['two questions, each with its permission', [QUESTION, permissionFor('AskUserQuestion'), QUESTION, permissionFor('AskUserQuestion')], 'aabb'],
    ['two questions known only by their permission', [permissionFor('AskUserQuestion'), permissionFor('AskUserQuestion')], 'ab'],
    ['a permission after a question', [QUESTION, PERMISSION], 'ab'],
    ['two dialogs', [DIALOG_NOTICE, DIALOG_NOTICE], 'ab'],
  ])('%s', (_name, events, expected) => {
    const marks = events.map((event) => {
      fire(event);
      return mark();
    });
    const known = [...new Set(marks.filter((value) => value !== undefined))];
    expect(marks.map((value) => (value === undefined ? '-' : 'abc'[known.indexOf(value)])).join('')).toBe(expected);
  });

  // plan-needs_input_signal/REQ-6: a subagent starts a tool while the request waits
  it('stays the same when the notification comes after a PreToolUse with the list still on the screen', () => {
    open();
    const first = mark();
    fire(toolStarts);
    fire(PROMPT_NOTICE);
    expect(first).toEqual(expect.any(Number));
    expect(mark()).toBe(first);
  });

  // plan-needs_input_signal/REQ-6: the same permission can show another list
  it('does not follow the list of the open request', () => {
    open();
    const [first, list] = [mark(), request()!.list];
    shown = SECOND;
    pass(TWO_CHECKS);
    expect(request()!.list, 'the list is another one').not.toBe(list);
    expect(mark()).toBe(first);
  });
});

describe('offersAnswer', () => {
  const offers = (option: number, list = request()?.list ?? 0) => tracker.offersAnswer('s1', list, option);

  // plan-unified_ui/REQ-68
  it('is true only for an option of the list that is on the screen now', () => {
    expect(offers(1, 1), 'no request').toBe(false);
    open();
    const { list } = request()!;
    expect([0, 1, 2, 3, 4].map((option) => offers(option))).toEqual([false, true, true, true, false]);
    expect(offers(1, list - 1), 'an old list').toBe(false);
    expect(offers(1, list + 1), 'a list that never was').toBe(false);
    expect(tracker.offersAnswer('unknown', list, 1)).toBe(false);
    shown = SECOND;
    expect(offers(1, list), 'another list, before any check').toBe(false);
    shown = undefined;
    expect(offers(1, list), 'no list, before any check').toBe(false);
  });

  // plan-unified_ui/REQ-68: the numbered keys answer a permission only
  it('is false for a question', () => {
    open(QUESTION);
    expect(offers(1)).toBe(false);
  });

  // session-state-tracker, "With no option read, the options are 1, 2 and 3"
  it('takes 1, 2 and 3 when the list has no readable option', () => {
    open(PERMISSION, listOf('a panel'));
    expect(request()?.options).toEqual([]);
    expect([1, 2, 3, 4].map((option) => offers(option))).toEqual([true, true, true, false]);
  });
});
