import path from 'node:path';
import type { AnswerList } from './answer-list.js';
import { sendHoldOf } from './send-hold.js';
import type { SessionFavoriteStore } from './session-favorite-store.js';
import type { SessionNameStore } from './session-name-store.js';
import { type WaitingDetail, waitingDetailOf } from './waiting-detail.js';

export type SessionState = 'working' | 'needs_input' | 'idle' | 'ended';

export type RequestKind = 'permission' | 'question';

export interface OpenRequest {
  kind: RequestKind;
  /** Grows with each new list of answers, so an answer to an old one is known. */
  list: number;
  /** Texts of the options of a permission, from number 1. Empty when the screen shows none. */
  options: string[];
}

export interface SessionSummary {
  id: string;
  folder: string;
  label: string;
  state: SessionState;
  lastActivity: string;
  waitingTool?: string;
  /** Lasts as long as the state, unlike `openRequest`. */
  requestKind?: RequestKind;
  /** Lasts as long as the state. Changes only with a new request, unlike the `list` of `openRequest`. */
  requestMark?: number;
  openRequest?: OpenRequest;
  /** The screen shows a list or a panel, and no request is open. */
  openPanel?: true;
  resumable?: true;
  favorite?: true;
}

export interface TrackedSession {
  readonly id: string;
  readonly cwd: string;
  onExit(listener: () => void): unknown;
  /** The list of answers on its screen. Without this method a request closes at the first sign of an answer. */
  answerList?(): AnswerList | undefined;
  /** Without these two methods no panel is known. */
  showsAnswerList?(): boolean;
  onScreenChange?(listener: () => void): unknown;
  readonly resumedFrom?: { sessionId: string; firstUserMessage?: string | null } | undefined;
}

export interface HookEvent {
  hook_event_name: string;
  tool_name?: unknown;
  tool_input?: unknown;
  notification_type?: unknown;
  prompt?: unknown;
  session_id?: unknown;
}

export interface SessionStateTrackerOptions {
  now?: () => Date;
  names?: Pick<SessionNameStore, 'get' | 'move' | 'onChange'>;
  favorites?: Pick<SessionFavoriteStore, 'has' | 'move' | 'onChange'>;
}

export type ChangeCause =
  | { type: 'track' }
  | { type: 'hook'; hookEventName: string }
  | { type: 'input' }
  | { type: 'request' }
  | { type: 'panel' }
  | { type: 'exit' }
  | { type: 'name' }
  | { type: 'favorite' };

type ChangeListener = (summary: SessionSummary, cause: ChangeCause) => void;
type RemoveListener = (sessionId: string) => void;

const LABEL_LENGTH = 80;
const ESCAPE = '\x1b';
const CTRL_C = '\x03';
const ASK_USER_QUESTION = 'AskUserQuestion';
const SCREEN_CHECK_MS = 250;
const DEFAULT_OPTIONS = 3;
// Two in a row: a screen that is being drawn again can miss its list for a moment.
const CHECKS_WITHOUT_LIST = 2;
const PASTES_AND_SEQUENCES =
  /\x1b\[200~[\s\S]*?\x1b\[201~|\x1b\[[0-?]*[ -/]*[@-~]|\x1b[P\]][^\x07\x1b]*(?:\x07|\x1b\\)|\x1bO./g;

interface Entry {
  summary: SessionSummary;
  defaultLabel: string;
  labelFromPrompt: boolean;
  claudeSessionId: string | undefined;
  lastPreToolUse?: string;
  lastPreToolUseDetail?: WaitingDetail | undefined;
  waitingDetail?: WaitingDetail | undefined;
  answerList: (() => AnswerList | undefined) | undefined;
  showsAnswerList: () => boolean;
  panelEnd?: NodeJS.Timeout | undefined;
  lists: number;
  /** Text of the list that the open request shows, once read. */
  listText?: string | undefined;
  listGone: boolean;
  answered: boolean;
  screenChecks?: NodeJS.Timeout | undefined;
  /** The last request is closed, and no new activity followed: a late notification can still speak of it. */
  requestClosed: boolean;
  requests: number;
  /** A late `permission_prompt` still speaks of the last request. */
  requestStands: boolean;
  /** The permission request of the last question has not come yet. */
  questionAsked: boolean;
}

function isToolName(value: unknown): value is string {
  return typeof value === 'string' && value !== '';
}

function requestKindOf(tool: string): RequestKind {
  return tool === ASK_USER_QUESTION ? 'question' : 'permission';
}

function stateOf(event: HookEvent): SessionState | undefined {
  switch (event.hook_event_name) {
    case 'UserPromptSubmit':
    case 'PostToolUse':
      return 'working';
    case 'PreToolUse':
      return event.tool_name === ASK_USER_QUESTION ? 'needs_input' : 'working';
    case 'PermissionRequest':
      return 'needs_input';
    case 'Stop':
      return 'idle';
    case 'Notification':
      if (event.notification_type === 'permission_prompt' || event.notification_type === 'elicitation_dialog') {
        return 'needs_input';
      }
      return event.notification_type === 'idle_prompt' ? 'idle' : undefined;
    default:
      return undefined;
  }
}

function canAnswer(data: string): boolean {
  return data === ESCAPE || /[\d\r\n\x03]/.test(data.replace(PASTES_AND_SEQUENCES, ''));
}

export function labelOf(prompt: unknown): string {
  if (typeof prompt !== 'string') return '';
  return Array.from(prompt.replace(/\s+/g, ' ').trim()).slice(0, LABEL_LENGTH).join('');
}

export class SessionStateTracker {
  readonly #now: () => Date;
  readonly #names: SessionStateTrackerOptions['names'];
  readonly #favorites: SessionStateTrackerOptions['favorites'];
  readonly #entries = new Map<string, Entry>();
  readonly #listeners = new Set<ChangeListener>();
  readonly #removeListeners = new Set<RemoveListener>();

  constructor(options: SessionStateTrackerOptions = {}) {
    this.#now = options.now ?? (() => new Date());
    this.#names = options.names;
    this.#favorites = options.favorites;
    this.#names?.onChange((key) => {
      for (const entry of this.#entries.values()) {
        if (this.#nameKey(entry) === key && this.#refreshLabel(entry)) this.#notify(entry.summary, { type: 'name' });
      }
    });
    this.#favorites?.onChange((key) => {
      for (const entry of this.#entries.values()) {
        if (this.#nameKey(entry) === key && this.#refreshFavorite(entry)) {
          this.#notify(entry.summary, { type: 'favorite' });
        }
      }
    });
  }

  track(session: TrackedSession): void {
    const resumedLabel = labelOf(session.resumedFrom?.firstUserMessage);
    const defaultLabel = resumedLabel || path.basename(session.cwd) || session.cwd;
    const summary: SessionSummary = {
      id: session.id,
      folder: session.cwd,
      label: defaultLabel,
      state: 'idle',
      lastActivity: this.#now().toISOString(),
    };
    if (session.resumedFrom?.sessionId) summary.resumable = true;
    const entry: Entry = {
      summary,
      defaultLabel,
      labelFromPrompt: resumedLabel !== '',
      claudeSessionId: session.resumedFrom?.sessionId,
      answerList: session.answerList && (() => session.answerList?.()),
      showsAnswerList: () => session.showsAnswerList?.() === true,
      lists: 0,
      listGone: false,
      answered: false,
      requestClosed: false,
      requests: 0,
      requestStands: false,
      questionAsked: false,
    };
    this.#refreshLabel(entry);
    this.#refreshFavorite(entry);
    this.#entries.set(session.id, entry);
    this.#notify(entry.summary, { type: 'track' });
    session.onScreenChange?.(() => this.lookAtScreen(session.id));
    session.onExit(() => {
      this.#closeRequest(entry);
      this.#closePanel(entry);
      this.#update(session.id, { state: 'ended', lastActivity: this.#now().toISOString() }, { type: 'exit' });
    });
  }

  applyHookEvent(sessionId: string, event: HookEvent): boolean {
    const entry = this.#entries.get(sessionId);
    if (!entry) return false;
    if (entry.summary.state !== 'ended' && typeof event.session_id === 'string' && event.session_id !== '') {
      this.#setClaudeSessionId(entry, event.session_id);
    }
    const state = stateOf(event);
    if (entry.summary.state === 'ended' || state === undefined) return true;
    const isIdleReminder = event.hook_event_name === 'Notification' && event.notification_type === 'idle_prompt';
    if (isIdleReminder && entry.summary.state === 'idle') return true;
    if (event.hook_event_name === 'PreToolUse' && isToolName(event.tool_name)) {
      entry.lastPreToolUse = event.tool_name;
      entry.lastPreToolUseDetail = waitingDetailOf(event);
    }
    this.#countRequest(entry, event);
    const changes: Partial<SessionSummary> = { state };
    if (state === 'needs_input') changes.requestMark = entry.requests;
    if (!isIdleReminder) changes.lastActivity = this.#now().toISOString();
    if (event.hook_event_name === 'PermissionRequest' && isToolName(event.tool_name)) {
      changes.waitingTool = event.tool_name;
      changes.requestKind = requestKindOf(event.tool_name);
      entry.waitingDetail = waitingDetailOf(event);
    } else if (event.hook_event_name === 'Notification' && event.notification_type === 'permission_prompt') {
      changes.waitingTool = entry.summary.waitingTool ?? entry.lastPreToolUse;
      if (changes.waitingTool !== undefined) changes.requestKind = entry.summary.requestKind ?? requestKindOf(changes.waitingTool);
      entry.waitingDetail ??= entry.lastPreToolUseDetail;
    } else if (event.hook_event_name === 'PreToolUse' && event.tool_name === ASK_USER_QUESTION) {
      changes.requestKind = 'question';
      entry.waitingDetail = entry.lastPreToolUseDetail;
    } else if (event.hook_event_name === 'Notification' && event.notification_type === 'elicitation_dialog') {
      changes.requestKind = 'question';
    }
    if (event.hook_event_name === 'UserPromptSubmit') changes.resumable = true;
    if (event.hook_event_name === 'UserPromptSubmit' && !entry.labelFromPrompt) {
      const label = labelOf(event.prompt);
      if (label !== '') {
        entry.defaultLabel = label;
        changes.label = this.#labelOf(entry);
        entry.labelFromPrompt = true;
      }
    }
    this.#followRequest(entry, event, state, changes.waitingTool);
    this.#update(sessionId, changes, { type: 'hook', hookEventName: event.hook_event_name });
    return true;
  }

  applyUserInput(sessionId: string, data: string): void {
    const entry = this.#entries.get(sessionId);
    if (!entry || entry.summary.state === 'ended') return;
    const changes: Partial<SessionSummary> = { lastActivity: this.#now().toISOString() };
    const interrupts = data === ESCAPE || data === CTRL_C;
    if (interrupts && (entry.summary.state === 'working' || entry.summary.state === 'needs_input')) {
      changes.state = 'idle';
    }
    if (canAnswer(data)) this.#closeRequestOnceAnswered(entry);
    this.#update(sessionId, changes, { type: 'input' });
  }

  /** Whether this list of a permission is still the one on the screen, and has this option. */
  offersAnswer(sessionId: string, list: number, option: number): boolean {
    const entry = this.#entries.get(sessionId);
    if (!entry) return false;
    if (this.#readList(entry)) this.#notify(entry.summary, { type: 'request' });
    const { openRequest } = entry.summary;
    if (openRequest?.kind !== 'permission' || openRequest.list !== list || entry.listGone) return false;
    return option >= 1 && option <= (openRequest.options.length || DEFAULT_OPTIONS);
  }

  /** Brings the open panel up to date with the screen. */
  lookAtScreen(sessionId: string): void {
    const entry = this.#entries.get(sessionId);
    if (!entry || entry.summary.state === 'ended') return;
    if (this.#hasPanel(entry)) {
      this.#keepPanel(entry);
      if (entry.summary.openPanel) return;
      entry.summary = { ...entry.summary, openPanel: true };
      this.#notify(entry.summary, { type: 'panel' });
    } else if (entry.summary.openPanel) {
      // A second look: a screen that is being drawn again can miss its panel for a moment.
      entry.panelEnd ??= setTimeout(() => {
        this.#keepPanel(entry);
        if (this.#hasPanel(entry) || !this.#closePanel(entry)) return;
        this.#notify(entry.summary, { type: 'panel' });
      }, SCREEN_CHECK_MS).unref();
    }
  }

  get(sessionId: string): SessionSummary | undefined {
    const entry = this.#entries.get(sessionId);
    return entry && { ...entry.summary };
  }

  waitingDetail(sessionId: string): WaitingDetail | undefined {
    const detail = this.#entries.get(sessionId)?.waitingDetail;
    return detail && structuredClone(detail);
  }

  claudeSessionId(sessionId: string): string | undefined {
    return this.#entries.get(sessionId)?.claudeSessionId;
  }

  liveClaudeSessionIds(): Set<string> {
    const ids = new Set<string>();
    for (const entry of this.#entries.values()) {
      if (entry.summary.state !== 'ended' && entry.claudeSessionId) ids.add(entry.claudeSessionId);
    }
    return ids;
  }

  list(): SessionSummary[] {
    return [...this.#entries.values()].map((entry) => ({ ...entry.summary }));
  }

  dismiss(sessionId: string): boolean {
    if (this.#entries.get(sessionId)?.summary.state !== 'ended') return false;
    this.#entries.delete(sessionId);
    for (const listener of this.#removeListeners) listener(sessionId);
    return true;
  }

  onChange(listener: ChangeListener): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  onRemove(listener: RemoveListener): () => void {
    this.#removeListeners.add(listener);
    return () => this.#removeListeners.delete(listener);
  }

  #nameKey(entry: Entry): string {
    return entry.claudeSessionId ?? entry.summary.id;
  }

  #labelOf(entry: Entry): string {
    return this.#names?.get(this.#nameKey(entry)) ?? entry.defaultLabel;
  }

  #refreshLabel(entry: Entry): boolean {
    const label = this.#labelOf(entry);
    if (label === entry.summary.label) return false;
    entry.summary = { ...entry.summary, label };
    return true;
  }

  #refreshFavorite(entry: Entry): boolean {
    const favorite = this.#favorites?.has(this.#nameKey(entry)) === true;
    if (favorite === (entry.summary.favorite === true)) return false;
    const { favorite: _previous, ...rest } = entry.summary;
    entry.summary = favorite ? { ...rest, favorite: true } : rest;
    return true;
  }

  #setClaudeSessionId(entry: Entry, claudeSessionId: string): void {
    const previousKey = this.#nameKey(entry);
    entry.claudeSessionId = claudeSessionId;
    if (previousKey === claudeSessionId) return;
    void this.#names?.move(previousKey, claudeSessionId).catch(() => undefined);
    void this.#favorites?.move(previousKey, claudeSessionId).catch(() => undefined);
    if (this.#refreshLabel(entry)) this.#notify(entry.summary, { type: 'name' });
    if (this.#refreshFavorite(entry)) this.#notify(entry.summary, { type: 'favorite' });
  }

  #countRequest(entry: Entry, event: HookEvent): void {
    const name = event.hook_event_name;
    const question = event.tool_name === ASK_USER_QUESTION;
    // A list still on the screen: the event comes from a subagent, while the request waits.
    if ((name === 'PreToolUse' || name === 'UserPromptSubmit') && entry.answerList?.() === undefined) entry.requestStands = false;
    const starts =
      (name === 'PreToolUse' && question) ||
      (name === 'PermissionRequest' && !(question && entry.questionAsked)) ||
      (name === 'Notification' && event.notification_type === 'elicitation_dialog') ||
      (name === 'Notification' && event.notification_type === 'permission_prompt' && !entry.requestStands);
    if (question && name === 'PreToolUse') entry.questionAsked = true;
    if (question && name === 'PermissionRequest') entry.questionAsked = false;
    if (!starts) return;
    entry.requests += 1;
    entry.requestStands = true;
  }

  #followRequest(entry: Entry, event: HookEvent, state: SessionState, waitingTool: string | undefined): void {
    const { hook_event_name: name } = event;
    if (name === 'PreToolUse' || name === 'UserPromptSubmit') entry.requestClosed = false;
    if (state !== 'needs_input') return this.#closeRequestOnceAnswered(entry);
    if (name !== 'Notification') return this.#openRequest(entry, event.tool_name === ASK_USER_QUESTION ? 'question' : 'permission');
    if (entry.summary.openRequest !== undefined) return;
    if (entry.requestClosed && entry.answerList?.() === undefined) return;
    const permission = event.notification_type === 'permission_prompt' && waitingTool !== ASK_USER_QUESTION;
    this.#openRequest(entry, permission ? 'permission' : 'question');
  }

  #openRequest(entry: Entry, kind: OpenRequest['kind']): void {
    entry.requestClosed = false;
    entry.answered = false;
    entry.listText = undefined;
    entry.listGone = false;
    entry.lists += 1;
    this.#closePanel(entry);
    entry.summary = { ...entry.summary, openRequest: { kind, list: entry.lists, options: [] } };
    this.#readList(entry);
    this.#startScreenChecks(entry);
  }

  /** Whether the open permission shows another list than before. The keys of the phone follow it. */
  #readList(entry: Entry): boolean {
    const { openRequest } = entry.summary;
    if (openRequest?.kind !== 'permission' || !entry.answerList) return false;
    const shown = entry.answerList();
    if (!shown) {
      entry.listGone = entry.listText !== undefined;
      return false;
    }
    if (shown.text === entry.listText && !entry.listGone) return false;
    entry.listText = shown.text;
    entry.listGone = false;
    entry.lists += 1;
    entry.summary = { ...entry.summary, openRequest: { kind: 'permission', list: entry.lists, options: shown.options } };
    return true;
  }

  #closeRequest(entry: Entry): void {
    this.#stopScreenChecks(entry);
    if (entry.summary.openRequest === undefined) return;
    entry.requestClosed = true;
    const { openRequest: _closed, ...rest } = entry.summary;
    entry.summary = rest;
  }

  #hasPanel(entry: Entry): boolean {
    return sendHoldOf({ openRequest: entry.summary.openRequest, showsAnswerList: entry.showsAnswerList }) === 'panel';
  }

  #keepPanel(entry: Entry): void {
    clearTimeout(entry.panelEnd);
    entry.panelEnd = undefined;
  }

  #closePanel(entry: Entry): boolean {
    this.#keepPanel(entry);
    if (!entry.summary.openPanel) return false;
    const { openPanel: _closed, ...rest } = entry.summary;
    entry.summary = rest;
    return true;
  }

  /** The list of answers leaves the screen a moment after the answer. It stays for a second request or question. */
  #closeRequestOnceAnswered(entry: Entry): void {
    if (entry.summary.openRequest === undefined || entry.answered) return;
    if (!entry.answerList) return this.#closeRequest(entry);
    entry.answered = true;
    this.#startScreenChecks(entry);
  }

  #startScreenChecks(entry: Entry): void {
    this.#stopScreenChecks(entry);
    const { answerList } = entry;
    if (!answerList) return;
    let without = 0;
    entry.screenChecks = setInterval(() => {
      const changed = this.#readList(entry);
      without = entry.answered && !answerList() ? without + 1 : 0;
      const over = without === CHECKS_WITHOUT_LIST;
      if (over) this.#closeRequest(entry);
      if (changed || over) this.#notify(entry.summary, { type: 'request' });
    }, SCREEN_CHECK_MS);
    entry.screenChecks.unref();
  }

  #stopScreenChecks(entry: Entry): void {
    clearInterval(entry.screenChecks);
    entry.screenChecks = undefined;
  }

  #update(sessionId: string, changes: Partial<SessionSummary>, cause: ChangeCause): void {
    const entry = this.#entries.get(sessionId);
    if (!entry) return;
    entry.summary = { ...entry.summary, ...changes };
    if (entry.summary.state !== 'needs_input' || entry.summary.waitingTool === undefined) delete entry.summary.waitingTool;
    if (entry.summary.state !== 'needs_input') {
      delete entry.summary.requestKind;
      delete entry.summary.requestMark;
      entry.waitingDetail = undefined;
    }
    this.#notify(entry.summary, cause);
  }

  #notify(summary: SessionSummary, cause: ChangeCause): void {
    for (const listener of this.#listeners) listener({ ...summary }, { ...cause });
  }
}
