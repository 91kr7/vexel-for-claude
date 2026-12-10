import { type DragEvent, type Ref, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { type IBufferRange, type ITheme, Terminal } from '@xterm/xterm';
import { type ISearchOptions, SearchAddon } from '@xterm/addon-search';
import '@xterm/xterm/css/xterm.css';
import { TurnPanel } from '../activity/TurnPanel';
import { TurnPanelButton } from '../activity/TurnPanelButton';
import { desktopFilePathLookup } from '../desktop-bridge';
import { isMacPage, isWindowsBackend } from '../page-platform';
import { isMacEditingKey } from '../shortcut-keys';
import { rowKeysText, shortcutCommandOf, terminalShortcutOf } from '../shortcut-map';
import { ErrorMessage } from '../feedback/ErrorMessage';
import { ProgressIndicator } from '../feedback/ProgressIndicator';
import { GitExplorerButton } from '../git/GitExplorerButton';
import { GitExplorerPanel } from '../git/GitExplorerPanel';
import { ExitPresence } from '../motion/ExitPresence';
import { useRepositoryLookup } from '../git/repository-lookup-store';
import { CirclePauseIcon, SearchIcon } from '../icons/Icons';
import { folderNameOf } from './Avatar';
import { droppedPathsText } from './dropped-paths-text';
import { openLink } from './link-opener';
import { SessionFooter } from './SessionFooter';
import type { SessionSummary } from './live-session-store';
import { SessionHeader, type SessionHeaderSummary } from './SessionHeader';
import { StopSessionButton } from './StopSessionButton';
import { pageTerminalFontSizeStore, useTerminalFontSize } from './terminal-font-size-store';
import { pageThemeStore } from '../theme/theme-store';
import { TerminalSearchBox, type TerminalSearchResults } from './TerminalSearchBox';
import { TerminalZoomControls } from './TerminalZoomControls';
import { loadWebAddressLinks } from './web-address-links';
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
  session?: SessionHeaderSummary & Pick<SessionSummary, 'environment'>;
  sessions?: readonly SessionSummary[];
  onLeaveTerminal: () => void;
  focusRef?: Ref<{ focus(): void }>;
}

interface TerminalSearch {
  addon: SearchAddon;
  options: ISearchOptions;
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

// Ctrl+Shift+C and Ctrl+Shift+V, as in Windows Terminal.
function windowsClipboardKeyOf(event: KeyboardEvent): 'copy' | 'paste' | null {
  if (!event.ctrlKey || !event.shiftKey || event.altKey || event.metaKey) return null;
  if (event.code === 'KeyC') return 'copy';
  return event.code === 'KeyV' ? 'paste' : null;
}

function copySelection(terminal: Terminal): void {
  const selection = terminal.getSelection();
  if (selection) void navigator.clipboard.writeText(selection).catch(() => undefined);
}

function pasteClipboard(terminal: Terminal): void {
  void navigator.clipboard
    .readText()
    .then((text) => {
      if (text) terminal.paste(text);
    })
    .catch(() => undefined);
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

export function SessionView({ sessionId, session, sessions, onLeaveTerminal, focusRef }: SessionViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<Terminal | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const searchRef = useRef<TerminalSearch | null>(null);
  const searchFieldRef = useRef<HTMLInputElement>(null);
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
  const repository = useRepositoryLookup(session?.folder, gitRevision, session?.environment);
  const [gitOpen, setGitOpen] = useState(false);
  const gitShown = gitOpen && (repository.status === 'repositories' || repository.status === 'error');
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
  useImperativeHandle(focusRef, () => ({ focus: () => terminalRef.current?.focus() }), []);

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
    void loadTerminalFont(fontFamily, fontSizeStore.getSnapshot()).then(() => {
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
      if (size) terminal.resize(size.cols, size.rows);
    };
    const webAddressLinks = loadWebAddressLinks(terminal, openOnModifierClick);
    const searchAddon = new SearchAddon();
    terminal.loadAddon(searchAddon);
    const searchResultsSubscription = searchAddon.onDidChangeResults(({ resultIndex, resultCount }) =>
      setSearchResults({ index: resultIndex, total: resultCount }),
    );
    terminal.open(container);
    measureGlyphsExactly(terminal);
    fit();
    terminalRef.current = terminal;
    searchRef.current = { addon: searchAddon, options: searchOptions(container) };

    const listeners = new AbortController();
    const { signal } = listeners;
    let socket: WebSocket;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const send = (message: object) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    };
    const sendSize = () => send({ type: 'resize', cols: terminal.cols, rows: terminal.rows });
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
          terminal.write(event.data);
          if (snapshotShown) return;
          snapshotShown = true;
          setLoading(false);
        },
        { signal },
      );
      socket.addEventListener(
        'close',
        (event: CloseEvent) => {
          const lost = event.code !== SESSION_ENDED && event.code !== SESSION_NOT_FOUND;
          if (!reconnecting || snapshotShown) {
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
    terminal.attachCustomKeyEventHandler((event) => {
      if (isMacEditingKey(event)) return true;
      if (isWindowsBackend()) {
        // Windows sends AltGr as Ctrl+Alt: the terminal types the character of the layout.
        if (event.ctrlKey && event.altKey && !event.metaKey) return true;
        const clipboardKey = windowsClipboardKeyOf(event);
        if (clipboardKey) {
          event.preventDefault();
          if (event.type === 'keydown') {
            if (clipboardKey === 'copy') copySelection(terminal);
            else pasteClipboard(terminal);
          }
          return false;
        }
      }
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
    // While a side panel slides or the main view animates, the terminal fits once at the end, not at each frame.
    const workspace = container.closest('.session-workspace');
    const mainView = container.closest('.main-view');
    const runningEffects = () =>
      [workspace?.querySelector('.git-explorer-panel'), workspace?.querySelector('.turn-panel'), mainView]
        .flatMap((element) => element?.getAnimations?.() ?? [])
        .filter((animation) => animation.playState === 'running');
    let fitWaits = false;
    const fitAfterEffects = () => {
      if (signal.aborted || fitWaits) return;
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
    terminal.focus();

    return () => {
      listeners.abort();
      clearTimeout(retry);
      resizeObserver.disconnect();
      unsubscribeFontSize();
      unsubscribeTheme();
      inputSubscription.dispose();
      resizeSubscription.dispose();
      webAddressLinks.dispose();
      searchResultsSubscription.dispose();
      socket.close();
      terminal.dispose();
      setLinkTooltip(null);
      terminalRef.current = null;
      socketRef.current = null;
      searchRef.current = null;
    };
  }

  const interrupt = () => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({ type: 'input', data: ESCAPE }));
    }
    terminalRef.current?.focus();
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
    searchRef.current?.addon.clearDecorations();
    terminalRef.current?.clearSelection();
    setSearchResults(null);
  };

  const changeSearchQuery = (query: string) => {
    setSearchQuery(query);
    if (query === '') clearSearch();
    else searchRef.current?.addon.findNext(query, searchRef.current.options);
  };

  const findNext = () => {
    if (searchQuery !== '') searchRef.current?.addon.findNext(searchQuery, searchRef.current.options);
  };

  const findPrevious = () => {
    if (searchQuery !== '') searchRef.current?.addon.findPrevious(searchQuery, searchRef.current.options);
  };

  const closeSearch = () => {
    clearSearch();
    setSearchOpen(false);
    setSearchQuery('');
    terminalRef.current?.focus();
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
    const environment = session?.environment;
    if (isWindowsBackend() && environment !== undefined && environment !== 'Windows') {
      void pasteDistributionPaths(terminal, paths);
      return;
    }
    terminal.paste(droppedPathsText(paths));
    terminal.focus();
  };

  // A hosted WSL session gets the paths that its distribution sees.
  const pasteDistributionPaths = async (terminal: Terminal, paths: string[]) => {
    try {
      const response = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/dropped-paths`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paths }),
      });
      if (!response.ok) return;
      const body = (await response.json()) as { paths: string[] };
      terminal.paste(droppedPathsText(body.paths, { linux: true }));
      terminal.focus();
    } catch {
      return;
    }
  };

  return (
    <div className="session-view">
      <SessionHeader
        session={session}
        leadingActions={
          <>
            <GitExplorerButton lookup={repository} open={gitShown} onToggle={toggleGit} />
            <TurnPanelButton open={turnOpen} onToggle={toggleTurn} />
            <button type="button" className="session-search-button" aria-label="Search" title={`Search (${rowKeysText('terminal-search')})`} onClick={openSearch}>
              <SearchIcon />
            </button>
          </>
        }
        actions={
          <>
            {session?.state !== 'ended' && (
              <button type="button" className="button-interrupt session-interrupt" onClick={interrupt}>
                <CirclePauseIcon />
                Interrupt
              </button>
            )}
            <StopSessionButton sessionId={sessionId} state={session?.state} folderName={session && folderNameOf(session.folder)} />
          </>
        }
      />
      {connectionError && <ErrorMessage className="session-alert">{connectionError}</ErrorMessage>}
      <div className="session-workspace">
        <div
          className={dropTarget ? 'session-terminal-panel drop-target' : 'session-terminal-panel'}
          role="region"
          aria-label={session ? `Terminal: ${folderNameOf(session.folder)}` : 'Terminal'}
          onDragOver={dragOver}
          onDragLeave={dragLeave}
          onDrop={drop}
        >
          <div className="session-terminal" ref={containerRef} />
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
        <ExitPresence>
          {gitShown && <GitExplorerPanel lookup={repository} folder={session?.folder} onRefresh={refreshGit} sessions={sessions} environment={session?.environment} />}
        </ExitPresence>
        <ExitPresence>{turnOpen && <TurnPanel sessionId={sessionId} />}</ExitPresence>
      </div>
      {linkTooltip && (
        <div className="terminal-link-tooltip vx-popup-glass" role="tooltip" style={{ left: linkTooltip.left, top: linkTooltip.top }}>
          {linkTooltip.address}
        </div>
      )}
      <SessionFooter
        session={session}
        end={
          <TerminalZoomControls
            size={fontSize}
            onSmaller={() => fontSizeStore.smaller()}
            onReset={() => fontSizeStore.reset()}
            onLarger={() => fontSizeStore.larger()}
          />
        }
      />
    </div>
  );
}
