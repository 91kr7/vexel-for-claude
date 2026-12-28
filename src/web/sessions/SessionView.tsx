import { type ClipboardEvent, type DragEvent, type MouseEvent as ReactMouseEvent, type Ref, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { type IBufferRange, type ITheme, Terminal } from '@xterm/xterm';
import { type ISearchOptions, SearchAddon } from '@xterm/addon-search';
import '@xterm/xterm/css/xterm.css';
import { TurnPanel } from '../activity/TurnPanel';
import { TurnPanelButton } from '../activity/TurnPanelButton';
import { desktopFilePathLookup } from '../desktop-bridge';
import { isMacPage } from '../page-platform';
import { isMacEditingKey } from '../shortcut-keys';
import { rowKeysText, shortcutCommandOf, terminalShortcutOf } from '../shortcut-map';
import { ErrorMessage } from '../feedback/ErrorMessage';
import { ProgressIndicator } from '../feedback/ProgressIndicator';
import { GitExplorerButton, hasGitExplorer } from '../git/GitExplorerButton';
import { GitExplorerPanel } from '../git/GitExplorerPanel';
import { ExitPresence } from '../motion/ExitPresence';
import { useRepositoryLookup } from '../git/repository-lookup-store';
import { onWake } from '../remote/wake-signal';
import { SearchIcon, StopIcon } from '../icons/Icons';
import { folderNameOf } from './Avatar';
import { droppedPathsText } from './dropped-paths-text';
import { keepLinksFresh } from './fresh-links';
import { resizeWithSelection } from './kept-selection';
import { openLink } from './link-opener';
import { SessionFooter } from './SessionFooter';
import type { SessionSummary } from './live-session-store';
import { MessageField } from './MessageField';
import { SessionHeader, type SessionHeaderSummary } from './SessionHeader';
import { ResumeSessionButton, useSessionResume } from './ResumeSessionButton';
import { SessionMenu } from './SessionMenu';
import { snapshotForAnyHeight } from './snapshot-replay';
import { StopSessionButton } from './StopSessionButton';
import { pageTerminalFontSizeStore, useTerminalFontSize } from './terminal-font-size-store';
import { pageThemeStore } from '../theme/theme-store';
import { TerminalKeyBar } from './TerminalKeyBar';
import { scrollOnSwipe } from './terminal-swipe';
import { TerminalSearchBox, type TerminalSearchResults } from './TerminalSearchBox';
import { TerminalZoomControls } from './TerminalZoomControls';
import { isTouchTerminal } from './touch-terminal';
import { loadWebAddressLinks } from './web-address-links';
import { type HoldFields, isHeld, writingPlaceOf } from './writing-place';
import { unfinishedLayout } from '../unfinished-layout';
import { useUserShortcutKeys } from '../user-shortcut-keys';

const ESCAPE = '\x1b';
const SESSION_ENDED = 1000;
const SESSION_NOT_FOUND = 4404;
const RETRY_DELAY_MS = 2000;
const TERMINAL_LINE_HEIGHT = 1.2;
const LINK_TOOLTIP_OFFSET = 12;
const LINK_TOOLTIP_MAX_WIDTH = 480;
const DROP_NOTICE_MS = 4000;
const MINIMUM_COLS = 2;
const MINIMUM_ROWS = 1;
const XTERM_SCROLLBAR_WIDTH = 14;
const GLYPH_MEASURE_REPEAT = 256;

interface SessionViewProps {
  sessionId: string;
  session?: SessionHeaderSummary & HoldFields;
  sessions?: readonly SessionSummary[];
  onLeaveTerminal: () => void;
  onResumed?: (sessionId: string) => void;
  /** Given in the phone layout only. */
  onBackToList?: () => void;
  focusRef?: Ref<{ focus(): void }>;
}

interface TerminalSearch {
  addon: SearchAddon;
  options: ISearchOptions;
  /** The selection is the current match. */
  active: boolean;
  /** The terminal changed size after the last search: the add-on still holds the old cells of the matches. */
  outdated: boolean;
}

interface LinkTooltip {
  address: string;
  left: number;
  top: number;
}

const isFileDrag = (event: DragEvent) => event.dataTransfer.types.includes('Files');

function attachUrl(sessionId: string): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/api/sessions/${encodeURIComponent(sessionId)}/attach`;
}

function closeMessage(code: number): string | null {
  if (code === SESSION_ENDED) return null;
  return code === SESSION_NOT_FOUND ? 'The session no longer exists.' : 'Connection to the session lost.';
}

function openOnModifierClick(event: MouseEvent, address: string): void {
  if (isMacPage() ? event.metaKey : event.ctrlKey) openLink(address);
}

function rangeText(terminal: Terminal, { start, end }: IBufferRange): string {
  let text = '';
  for (let y = start.y; y <= end.y; y++) {
    const line = terminal.buffer.active.getLine(y - 1);
    text += line?.translateToString(true, y === start.y ? start.x - 1 : 0, y === end.y ? end.x : undefined) ?? '';
  }
  return text;
}

function tooltipAt(event: MouseEvent, address: string): LinkTooltip {
  const rightmost = window.innerWidth - LINK_TOOLTIP_MAX_WIDTH - LINK_TOOLTIP_OFFSET;
  return {
    address,
    left: Math.max(LINK_TOOLTIP_OFFSET, Math.min(event.clientX + LINK_TOOLTIP_OFFSET, rightmost)),
    top: event.clientY + LINK_TOOLTIP_OFFSET,
  };
}

function cssVar(element: Element, name: string): string {
  return getComputedStyle(element).getPropertyValue(name).trim();
}

const ANSI_COLORS = [
  'black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white',
  'brightBlack', 'brightRed', 'brightGreen', 'brightYellow', 'brightBlue', 'brightMagenta', 'brightCyan', 'brightWhite',
] as const;

function ansiToken(color: string): string {
  return `--term-ansi-${color.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;
}

function terminalTheme(element: Element): ITheme {
  const theme: ITheme = {
    background: cssVar(element, '--term-bg'),
    foreground: cssVar(element, '--term-fg'),
    cursor: cssVar(element, '--term-cursor'),
    cursorAccent: cssVar(element, '--term-bg'),
    selectionBackground: cssVar(element, '--term-selection'),
  };
  // An unset ANSI token keeps the xterm.js default.
  for (const color of ANSI_COLORS) {
    const value = cssVar(element, ansiToken(color));
    if (value !== '') theme[color] = value;
  }
  return theme;
}

// Only the Light theme lifts text that Claude Code draws in its own colours.
function minimumContrastRatio(): number {
  return pageThemeStore().getSnapshot() === 'light' ? 4.5 : 1;
}

function searchOptions(element: Element): ISearchOptions {
  const match = cssVar(element, '--term-match-bg');
  const currentBorder = cssVar(element, '--term-match-current-border');
  return {
    caseSensitive: false,
    regex: false,
    wholeWord: false,
    decorations: {
      matchBackground: match,
      matchOverviewRuler: match,
      activeMatchBackground: cssVar(element, '--term-match-current-bg'),
      activeMatchBorder: currentBorder,
      activeMatchColorOverviewRuler: currentBorder,
    },
  };
}

// xterm measures the cell size when it opens, so the font must be ready first.
function loadTerminalFont(fontFamily: string, fontSize: number): Promise<unknown> {
  const faces = ['400', '500'].map((weight) => document.fonts.load(`${weight} ${fontSize}px ${fontFamily}`));
  return Promise.all(faces).catch(() => undefined);
}

interface GlyphWidthCache {
  _measureElements?: HTMLElement[];
  _measure(text: string, variant: number): number;
}

interface TerminalRenderService {
  dimensions: { device: { cell: { width: number; height: number } } };
  handleDevicePixelRatioChange?(): void;
  _renderer?: { value?: { _widthCache?: GlyphWidthCache } };
}

// xterm.js has no public cell size; FitAddon reads the same private render service.
function renderServiceOf(terminal: Terminal): TerminalRenderService | undefined {
  return (terminal as unknown as { _core?: { _renderService?: TerminalRenderService } })._core?._renderService;
}

interface TerminalFieldSync {
  _syncTextArea?(): void;
  _compositionHelper?: { updateCompositionElements(dontRecurse?: boolean): void };
}

// xterm.js moves its hidden field only when the cursor moves. Left outside a smaller terminal, it makes the browser
// scroll the page to it at the next typed text.
function moveFieldToCursor(terminal: Terminal): void {
  if (terminal.textarea) terminal.textarea.style.top = '0px';
  const core = (terminal as unknown as { _core?: TerminalFieldSync })._core;
  core?._syncTextArea?.();
  core?._compositionHelper?.updateCompositionElements(true);
}

// xterm.js measures glyphs with a whole-pixel `offsetWidth`, so its letter spacing draws a row wider than its cells and
// the row edge cuts the last glyph. The used width keeps the fraction and ignores transforms.
function measureGlyphsExactly(terminal: Terminal): void {
  const renderService = renderServiceOf(terminal);
  const widthCache = renderService?._renderer?.value?._widthCache;
  if (!widthCache?._measureElements) return;
  widthCache._measure = (text, variant) => {
    const element = widthCache._measureElements?.[variant];
    if (!element) return 0;
    element.textContent = text.repeat(GLYPH_MEASURE_REPEAT);
    return parseFloat(getComputedStyle(element).width) / GLYPH_MEASURE_REPEAT || 0;
  };
  renderService?.handleDevicePixelRatioChange?.();
}

// The most cells whose length, as xterm.js rounds it to CSS pixels, fits in `space`.
function cellsThatFit(space: number, deviceCellLength: number, minimum: number): number {
  const cellLength = deviceCellLength / window.devicePixelRatio;
  let cells = Math.floor(space / cellLength);
  if (Math.round(cells * cellLength) > space) cells -= 1;
  return Math.max(minimum, cells);
}

function contentBox(element: Element): { width: number; height: number } {
  const style = getComputedStyle(element);
  const px = (name: string) => parseFloat(style.getPropertyValue(name)) || 0;
  const frame = (start: string, end: string) =>
    style.boxSizing === 'border-box' ? px(`padding-${start}`) + px(`padding-${end}`) + px(`border-${start}-width`) + px(`border-${end}-width`) : 0;
  return { width: px('width') - frame('left', 'right'), height: px('height') - frame('top', 'bottom') };
}

// Before its first draw the scrollbar has no width yet: use the one xterm.js draws it with.
function scrollbarWidth(terminal: Terminal): number {
  const scrollbar = terminal.element?.querySelector<HTMLElement>('.xterm-scrollable-element > .scrollbar.vertical');
  return scrollbar?.offsetWidth || XTERM_SCROLLBAR_WIDTH;
}

function fittedSize(terminal: Terminal, panel: Element): { cols: number; rows: number } | undefined {
  const cell = renderServiceOf(terminal)?.dimensions.device.cell;
  if (!cell || cell.width <= 0 || cell.height <= 0) return undefined;
  const box = contentBox(panel);
  if (box.width <= 0 || box.height <= 0) return undefined;
  return {
    cols: cellsThatFit(box.width - scrollbarWidth(terminal), cell.width, MINIMUM_COLS),
    rows: cellsThatFit(box.height, cell.height, MINIMUM_ROWS),
  };
}

export function SessionView({ sessionId, session, sessions, onLeaveTerminal, onResumed, onBackToList, focusRef }: SessionViewProps) {
  const phone = onBackToList !== undefined;
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const sendSizeRef = useRef<(() => void) | null>(null);
  const searchRef = useRef<TerminalSearch | null>(null);
  const searchFieldRef = useRef<HTMLInputElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const messageFieldRef = useRef<{ focus(): void }>(null);
  const onLeaveTerminalRef = useRef(onLeaveTerminal);
  onLeaveTerminalRef.current = onLeaveTerminal;
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [linkTooltip, setLinkTooltip] = useState<LinkTooltip | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<TerminalSearchResults | null>(null);
  const [dropTarget, setDropTarget] = useState(false);
  const [dropNotice, setDropNotice] = useState(0);
  const fontSizeStore = pageTerminalFontSizeStore();
  const fontSize = useTerminalFontSize(fontSizeStore);
  useUserShortcutKeys();
  const [gitRevision, setGitRevision] = useState(0);
  const repository = useRepositoryLookup(session?.folder, gitRevision);
  const [gitOpen, setGitOpen] = useState(false);
  const gitShown = gitOpen && hasGitExplorer(repository);
  const [turnOpen, setTurnOpen] = useState(false);
  const refreshGit = () => setGitRevision((revision) => revision + 1);
  const toggleGit = () => {
    if (!gitShown) {
      refreshGit();
      setTurnOpen(false);
    }
    setGitOpen(!gitShown);
  };
  const toggleTurn = () => {
    if (!turnOpen) setGitOpen(false);
    setTurnOpen(!turnOpen);
  };
  const folderName = session && folderNameOf(session.folder);
  const [stopping, setStopping] = useState(false);
  const resume = useSessionResume(sessionId, onResumed);
  const resumable = session?.state === 'ended' && session.resumable === true;
  const hasMessageField = phone && session?.state !== 'ended';
  const writingPlace = writingPlaceOf(session, hasMessageField);
  const writingPlaceRef = useRef(writingPlace);
  writingPlaceRef.current = writingPlace;
  const focusWritingPlace = () => (writingPlaceRef.current === 'field' ? messageFieldRef : terminalRef).current?.focus();
  useImperativeHandle(focusRef, () => ({ focus: focusWritingPlace }), []);

  // Inert, the hidden field of the terminal takes no typed text, and the reports of the terminal still go out.
  const applyWritingPlace = () => {
    const textarea = terminalRef.current?.textarea;
    if (!textarea) return;
    const toField = writingPlaceRef.current === 'field';
    // The focus moves before the field of the terminal goes, or the on-screen keyboard closes.
    if (toField && document.activeElement === textarea) messageFieldRef.current?.focus();
    textarea.inert = toField;
  };
  useLayoutEffect(applyWritingPlace, [writingPlace]);

  const tapTerminal = (event: ReactMouseEvent) => {
    if (writingPlace !== 'field') return;
    event.preventDefault();
    messageFieldRef.current?.focus();
  };

  const pasteInTerminal = (event: ClipboardEvent) => {
    if (writingPlace !== 'field') return;
    event.preventDefault();
    event.stopPropagation();
  };

  useEffect(() => {
    if (dropNotice === 0) return;
    const timer = setTimeout(() => setDropNotice(0), DROP_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [dropNotice]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    setLoading(true);
    setConnectionError(null);
    setSearchOpen(false);
    setSearchQuery('');
    setSearchResults(null);

    const fontFamily = cssVar(container, '--font-mono');
    let cancelled = false;
    let closeTerminal: (() => void) | undefined;
    void loadTerminalFont(fontFamily, fontSizeStore.getSnapshot()).then(async () => {
      const layout = unfinishedLayout();
      if (layout) await layout;
      if (!cancelled) closeTerminal = openTerminal(container, fontFamily);
    });
    return () => {
      cancelled = true;
      closeTerminal?.();
    };
  }, [sessionId]);

  function openTerminal(container: HTMLDivElement, fontFamily: string): () => void {
    const terminal = new Terminal({
      cursorBlink: true,
      scrollback: 10_000,
      fontFamily,
      allowProposedApi: true,
      fontSize: fontSizeStore.getSnapshot(),
      lineHeight: TERMINAL_LINE_HEIGHT,
      theme: terminalTheme(container),
      minimumContrastRatio: minimumContrastRatio(),
      linkHandler: {
        activate: openOnModifierClick,
        hover: (event, address, range) => {
          if (rangeText(terminal, range) !== address) setLinkTooltip(tooltipAt(event, address));
        },
        leave: () => setLinkTooltip(null),
      },
    });
    const panel = container.closest('.session-terminal-panel') ?? container;
    const fit = () => {
      const size = fittedSize(terminal, panel);
      const search = searchRef.current;
      if (size && search?.active) {
        if (size.cols !== terminal.cols || size.rows !== terminal.rows) search.outdated = true;
        resizeWithSelection(terminal, size.cols, size.rows);
      } else if (size) {
        terminal.resize(size.cols, size.rows);
      }
      if (isTouchTerminal()) moveFieldToCursor(terminal);
    };
    const webAddressLinks = loadWebAddressLinks(terminal, openOnModifierClick);
    const searchAddon = new SearchAddon();
    terminal.loadAddon(searchAddon);
    const searchResultsSubscription = searchAddon.onDidChangeResults(({ resultIndex, resultCount }) =>
      setSearchResults({ index: resultIndex, total: resultCount }),
    );
    terminal.open(container);
    // xterm.js turns the autocorrection and the automatic capitals off by itself.
    if (isTouchTerminal()) terminal.textarea?.setAttribute('autocomplete', 'off');
    measureGlyphsExactly(terminal);
    fit();
    terminalRef.current = terminal;
    applyWritingPlace();
    searchRef.current = { addon: searchAddon, options: searchOptions(container), active: false, outdated: false };

    const listeners = new AbortController();
    const { signal } = listeners;
    scrollOnSwipe(terminal, container, signal);
    keepLinksFresh(terminal, container, signal);
    let socket: WebSocket;
    let connection: AbortController;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let lossShown = false;
    let over = false;
    const send = (message: object) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    };
    const sendSize = () => send({ type: 'resize', cols: terminal.cols, rows: terminal.rows });
    sendSizeRef.current = sendSize;
    // Input typed while the connection opens goes out, in order, once it is open.
    let pendingInput: string[] = [];
    const sendInput = (data: string) => {
      if (socket.readyState === WebSocket.CONNECTING) pendingInput.push(data);
      else send({ type: 'input', data });
    };
    const sendPendingInput = () => {
      for (const data of pendingInput) send({ type: 'input', data });
      pendingInput = [];
    };

    const connect = (reconnecting: boolean) => {
      connection = new AbortController();
      const { signal } = connection;
      socket = new WebSocket(attachUrl(sessionId));
      socketRef.current = socket;
      socket.addEventListener(
        'open',
        () => {
          sendSize();
          sendPendingInput();
        },
        { signal },
      );
      let snapshotShown = false;
      socket.addEventListener(
        'message',
        (event: MessageEvent<string>) => {
          if (!snapshotShown && reconnecting) {
            terminal.reset();
            setConnectionError(null);
          }
          terminal.write(snapshotShown ? event.data : snapshotForAnyHeight(event.data));
          if (snapshotShown) return;
          snapshotShown = true;
          lossShown = false;
          setLoading(false);
        },
        { signal },
      );
      socket.addEventListener(
        'close',
        (event: CloseEvent) => {
          const lost = event.code !== SESSION_ENDED && event.code !== SESSION_NOT_FOUND;
          over = !lost;
          if (!lossShown) {
            lossShown = true;
            terminal.write('\r\n\x1b[2m[Session disconnected]\x1b[0m\r\n');
            setLoading(false);
            setConnectionError(closeMessage(event.code));
          } else if (!lost) {
            setConnectionError(null);
          }
          if (lost) retry = setTimeout(() => connect(true), RETRY_DELAY_MS);
        },
        { signal },
      );
    };
    connect(false);
    const disconnect = () => {
      connection.abort();
      clearTimeout(retry);
      socket.close();
    };
    const stopWake = onWake(() => {
      if (over) return;
      disconnect();
      connect(true);
    });
    terminal.attachCustomKeyEventHandler((event) => {
      if (isMacEditingKey(event)) return true;
      if (shortcutCommandOf(event)) return false;
      const terminalShortcut = terminalShortcutOf(event);
      if (!terminalShortcut) return true;
      const shortcut = {
        'terminal-focus-list': () => onLeaveTerminalRef.current(),
        'terminal-search': openSearch,
        'terminal-larger-text': () => fontSizeStore.larger(),
        'terminal-smaller-text': () => fontSizeStore.smaller(),
        'terminal-default-text': () => fontSizeStore.reset(),
      }[terminalShortcut];
      event.preventDefault();
      if (event.type === 'keydown') shortcut();
      return false;
    });
    const inputSubscription = terminal.onData(sendInput);
    const resizeSubscription = terminal.onResize(sendSize);
    // While a side panel or the list slides, or the main view animates, the terminal fits once at the end, not at each frame.
    const workspace = container.closest('.session-workspace');
    const mainView = container.closest('.main-view');
    const appBody = container.closest('.app-body');
    const runningEffects = () =>
      [workspace?.querySelector('.git-explorer-panel'), workspace?.querySelector('.turn-panel'), appBody?.querySelector('.list-panel'), mainView]
        .flatMap((element) => element?.getAnimations?.() ?? [])
        .filter((animation) => animation.playState === 'running');
    let fitWaits = false;
    const fitAfterEffects = () => {
      if (signal.aborted || fitWaits) return;
      const wait = unfinishedLayout();
      if (wait) {
        fitWaits = true;
        void wait.then(() => {
          fitWaits = false;
          fitAfterEffects();
        });
        return;
      }
      const effects = runningEffects();
      if (effects.length === 0) return fit();
      fitWaits = true;
      void Promise.allSettled(effects.map((effect) => effect.finished)).then(() => {
        fitWaits = false;
        fitAfterEffects();
      });
    };
    const resizeObserver = new ResizeObserver(fitAfterEffects);
    resizeObserver.observe(panel);
    // xterm.js measures its cells again by itself only on a new pixel ratio, possibly after this listener.
    const fitNewCells = () => {
      renderServiceOf(terminal)?.handleDevicePixelRatioChange?.();
      fitAfterEffects();
    };
    const watchPixelRatio = () =>
      window.matchMedia?.(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener(
        'change',
        () => {
          fitNewCells();
          watchPixelRatio();
        },
        { once: true, signal },
      );
    watchPixelRatio();
    document.fonts.addEventListener?.('loadingdone', fitNewCells, { signal });
    const unsubscribeFontSize = fontSizeStore.subscribe(() => {
      terminal.options.fontSize = fontSizeStore.getSnapshot();
      fit();
    });
    const unsubscribeTheme = pageThemeStore().subscribe(() => {
      terminal.options.theme = terminalTheme(container);
      terminal.options.minimumContrastRatio = minimumContrastRatio();
      if (searchRef.current) searchRef.current.options = searchOptions(container);
    });
    // By touch the focus belongs to a tap: it opens the on-screen keyboard.
    if (!isTouchTerminal()) terminal.focus();

    return () => {
      listeners.abort();
      stopWake();
      resizeObserver.disconnect();
      unsubscribeFontSize();
      unsubscribeTheme();
      inputSubscription.dispose();
      resizeSubscription.dispose();
      webAddressLinks.dispose();
      searchResultsSubscription.dispose();
      disconnect();
      terminal.dispose();
      setLinkTooltip(null);
      terminalRef.current = null;
      socketRef.current = null;
      sendSizeRef.current = null;
      searchRef.current = null;
    };
  }

  // The server sends the digit only when this list is still on the screen.
  const sendAnswer = async (list: number, option: number) => {
    const response = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ list, option }),
    }).catch(() => undefined);
    if (response?.ok) inputSent();
  };

  // A message or an answer counts as use of this terminal, as typed input does: the session takes its size.
  const inputSent = () => {
    sendSizeRef.current?.();
    terminalRef.current?.scrollToBottom();
  };

  const interrupt = () => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'input', data: ESCAPE }));
    }
    // On a phone the menu has already given the focus back to its button.
    if (!phone) terminalRef.current?.focus();
  };

  const openSearch = () => {
    const field = searchFieldRef.current;
    if (!field) {
      setSearchOpen(true);
      return;
    }
    field.focus();
    field.select();
  };

  const clearSearch = () => {
    if (searchRef.current) searchRef.current.active = false;
    searchRef.current?.addon.clearDecorations();
    terminalRef.current?.clearSelection();
    setSearchResults(null);
  };

  const search = (query: string, direction: 'findNext' | 'findPrevious') => {
    const current = searchRef.current;
    if (!current) return;
    if (current.outdated && query === searchQuery && terminalRef.current?.hasSelection()) {
      // Without its remembered text the add-on reads the matches again and stays on the current one.
      current.addon.clearDecorations();
      current.addon.findPrevious(query, current.options);
    }
    current.active = true;
    current.outdated = false;
    current.addon[direction](query, current.options);
  };

  const changeSearchQuery = (query: string) => {
    setSearchQuery(query);
    if (query === '') clearSearch();
    else search(query, 'findNext');
  };

  const findNext = () => {
    if (searchQuery !== '') search(searchQuery, 'findNext');
  };

  const findPrevious = () => {
    if (searchQuery !== '') search(searchQuery, 'findPrevious');
  };

  const closeSearch = () => {
    clearSearch();
    setSearchOpen(false);
    setSearchQuery('');
    (phone ? menuButtonRef : terminalRef).current?.focus();
  };

  const acceptsDrop = () => session?.state !== 'ended' && desktopFilePathLookup() !== null;

  const dragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    if (acceptsDrop()) setDropTarget(true);
  };

  const dragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(false);
  };

  const drop = (event: DragEvent<HTMLDivElement>) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    setDropTarget(false);
    const pathOf = desktopFilePathLookup();
    if (!pathOf) {
      setDropNotice((count) => count + 1);
      return;
    }
    const terminal = terminalRef.current;
    if (session?.state === 'ended' || !terminal) return;
    const paths = Array.from(event.dataTransfer.files, pathOf).filter((path) => path !== '');
    if (paths.length === 0) return;
    terminal.paste(droppedPathsText(paths));
    terminal.focus();
  };

  const zoomControls = (
    <TerminalZoomControls
      size={fontSize}
      onSmaller={() => fontSizeStore.smaller()}
      onReset={() => fontSizeStore.reset()}
      onLarger={() => fontSizeStore.larger()}
    />
  );

  return (
    <div className="session-view">
      <SessionHeader
        session={session}
        onBackToList={onBackToList}
        leadingActions={
          <>
            {!phone && <GitExplorerButton lookup={repository} open={gitShown} onToggle={toggleGit} />}
            {!phone && <TurnPanelButton open={turnOpen} onToggle={toggleTurn} />}
            {!phone && (
              <button type="button" className="icon-button" aria-label="Search" title={`Search (${rowKeysText('terminal-search')})`} onClick={openSearch}>
                <SearchIcon />
              </button>
            )}
          </>
        }
        actions={
          !phone &&
          session?.state !== 'ended' && (
            <button type="button" className="button-interrupt session-interrupt" onClick={interrupt}>
              <StopIcon />
              <span className="button-text">Interrupt</span>
            </button>
          )
        }
        menu={
          <SessionMenu
            sessionId={sessionId}
            session={session}
            stopping={stopping}
            buttonRef={menuButtonRef}
            phoneParts={
              phone
                ? {
                    onInterrupt: session?.state === 'ended' ? undefined : interrupt,
                    onSearch: openSearch,
                    onToggleGit: hasGitExplorer(repository) ? toggleGit : undefined,
                    onOpenSubagents: toggleTurn,
                    textSize: zoomControls,
                  }
                : undefined
            }
          />
        }
      />
      {searchOpen && (
        <TerminalSearchBox
          query={searchQuery}
          results={searchResults}
          inputRef={searchFieldRef}
          onQueryChange={changeSearchQuery}
          onNext={findNext}
          onPrevious={findPrevious}
          onClose={closeSearch}
        />
      )}
      {connectionError && <ErrorMessage className="session-alert">{connectionError}</ErrorMessage>}
      <StopSessionButton sessionId={sessionId} state={session?.state} folderName={folderName} onBusyChange={setStopping} />
      {resume.error && <ErrorMessage className="session-alert">{resume.error}</ErrorMessage>}
      {resume.warning}
      <div className="session-workspace">
        <div
          className={dropTarget ? 'session-terminal-panel drop-target' : 'session-terminal-panel'}
          role="region"
          aria-label={folderName ? `Terminal: ${folderName}` : 'Terminal'}
          onDragOver={dragOver}
          onDragLeave={dragLeave}
          onDrop={drop}
        >
          <div className="session-terminal" ref={containerRef} onMouseDownCapture={tapTerminal} onPasteCapture={pasteInTerminal} />
          {dropNotice > 0 && (
            <div className="terminal-drop-notice" role="status">
              Paths can be dropped only in the desktop app.
            </div>
          )}
          {loading && (
            <div className="session-terminal-loading">
              <ProgressIndicator />
            </div>
          )}
        </div>
        {hasMessageField && (
          <div className="phone-writing">
            <TerminalKeyBar
              applicationCursorKeys={() => terminalRef.current?.modes.applicationCursorKeysMode === true}
              answers={session?.openRequest?.kind === 'permission' ? session.openRequest : undefined}
              onAnswer={(list, option) => void sendAnswer(list, option)}
              onKey={(data) => terminalRef.current?.input(data)}
            />
            <MessageField key={sessionId} sessionId={sessionId} held={isHeld(session)} onSent={inputSent} focusRef={messageFieldRef} />
          </div>
        )}
        {phone && resumable && (
          <div className="session-bottom">
            <ResumeSessionButton resume={resume} />
          </div>
        )}
        <ExitPresence>
          {gitShown && (
            <GitExplorerPanel lookup={repository} folder={session?.folder} onRefresh={refreshGit} sessions={sessions} onClose={toggleGit} />
          )}
        </ExitPresence>
        <ExitPresence>{turnOpen && <TurnPanel sessionId={sessionId} onClose={toggleTurn} />}</ExitPresence>
      </div>
      {linkTooltip && (
        <div className="terminal-link-tooltip vx-popup-glass" role="tooltip" style={{ left: linkTooltip.left, top: linkTooltip.top }}>
          {linkTooltip.address}
        </div>
      )}
      {!phone && (
        <SessionFooter
          session={session}
          end={
            <>
              {resumable && <ResumeSessionButton resume={resume} />}
              {zoomControls}
            </>
          }
        />
      )}
    </div>
  );
}
