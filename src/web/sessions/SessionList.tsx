import { type DragEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { ElapsedTime, useNow } from '../activity/ElapsedTime';
import { stallText } from '../activity/stall-text';
import { AreaState } from '../feedback/AreaState';
import { ClockIcon, PencilIcon } from '../icons/Icons';
import { useListCascade } from '../motion/list-cascade';
import { useListPresence } from '../motion/list-presence';
import { useSessionCommand } from '../shortcut-channel';
import { folderNameOf } from './Avatar';
import { EndedEntryActions } from './EndedEntryActions';
import { FavoriteButton } from './FavoriteButton';
import type { ContextOccupancy, LatestText, LiveActivity, LoadStatus, RunningTool, SessionSummary, SessionUsage, WaitingFor } from './live-session-store';
import { ProgressBar } from './ProgressBar';
import { RelativeTime } from './RelativeTime';
import { type NameEditorEnd, SessionNameEditor } from './SessionNameEditor';
import { groupSessions, type SessionGroupId, type SessionOrder } from './session-order';
import { StateBadge } from './StateBadge';
import { costText, INCOMPLETE_COST_TEXT, percentOf, usageLevelOf } from './usage-format';

function entryClass(session: SessionSummary): string {
  const classes = ['session-entry'];
  if (session.state === 'needs_input') classes.push('needs-input');
  if (session.state === 'ended') classes.push('ended');
  if (session.external) classes.push('external');
  return classes.join(' ');
}

function PermissionText({ session }: { session: SessionSummary }) {
  if (session.waitingTool === undefined) return <>{session.label}</>;
  return (
    <>
      Permission for <b>{session.waitingTool}</b>
    </>
  );
}

function EntryTitle({ session }: { session: SessionSummary }) {
  return (
    <span className="session-entry-title" title={session.folder}>
      {folderNameOf(session.folder)}
    </span>
  );
}

function EntryHeading({ session }: { session: SessionSummary }) {
  return (
    <>
      <EntryTitle session={session} />
      <span className="session-entry-star-slot" aria-hidden="true" />
    </>
  );
}

function RenameSlot() {
  return <span className="session-entry-rename-slot" aria-hidden="true" />;
}

function ToolLine({ tool }: { tool: RunningTool }) {
  const text = tool.argument === undefined ? tool.name : `${tool.name}: ${tool.argument}`;
  const others = tool.others > 0 ? `+${tool.others}` : undefined;
  return (
    <span className="session-entry-line session-entry-tool" title={others ? `${text} ${others}` : text}>
      <span className="session-entry-tool-text">{text}</span>
      {others && <span className="session-entry-tool-others">{others}</span>}
    </span>
  );
}

const STALL_AFTER_MS = 5 * 60 * 1000;

function shownActivityOf(session: SessionSummary): LiveActivity | undefined {
  const shown = session.liveActivity?.atWork === true && session.state !== 'needs_input' && session.state !== 'ended';
  return shown ? session.liveActivity : undefined;
}

function LatestTextLine({ latest }: { latest: LatestText }) {
  const prefix = latest.subagentType === undefined ? '' : `${latest.subagentType}: `;
  return (
    <span className="session-entry-line session-entry-latest" title={`${prefix}${latest.text}`}>
      <span className="session-entry-latest-text">
        {prefix && <b className="session-entry-latest-type">{prefix}</b>}
        {latest.text}
      </span>
      {latest.at !== undefined && (
        <span className="session-entry-latest-time">
          {' · '}
          <ElapsedTime since={latest.at} />
        </span>
      )}
    </span>
  );
}

function StallLine({ lastEventAt, waitingFor }: { lastEventAt: string; waitingFor?: WaitingFor }) {
  const silence = useNow() - Date.parse(lastEventAt);
  if (Number.isNaN(silence) || silence < STALL_AFTER_MS) return null;
  const text = stallText(silence, waitingFor);
  return (
    <span className="session-entry-line session-entry-stall" title={text}>
      <ClockIcon />
      <span className="session-entry-stall-text">{text}</span>
    </span>
  );
}

function EntryFigures({ usage, environment }: { usage?: SessionUsage; environment?: string }) {
  return (
    <span className="session-entry-figures">
      <ContextPercent context={usage?.context} />
      <EntryCost usage={usage} />
      {environment !== undefined && (
        <span className="mono-chip session-entry-environment" title={`Environment: ${environment}`}>
          {environment}
        </span>
      )}
    </span>
  );
}

function ContextPercent({ context }: { context?: ContextOccupancy }) {
  if (!context) return null;
  const percent = percentOf(context);
  return <span className={`session-entry-context usage-${usageLevelOf(percent)}`}>{`${percent}%`}</span>;
}

function EntryCost({ usage }: { usage?: SessionUsage }) {
  if (!usage?.cost) return null;
  return (
    <span className="session-entry-cost">
      {usage.context && <span aria-hidden="true">· </span>}
      <span title="Estimated cost at API list prices">{costText(usage.cost.usd)}</span>
      {usage.cost.incomplete && (
        <span className="usage-incomplete" role="img" aria-label={INCOMPLETE_COST_TEXT} title={INCOMPLETE_COST_TEXT}>
          *
        </span>
      )}
    </span>
  );
}

interface EntryProps {
  session: SessionSummary;
  open: boolean;
  onOpen: (sessionId: string) => void;
  editor?: ReactNode;
  star: ReactNode;
}

function EntryRow({ session, open, onOpen, editor, star }: EntryProps) {
  const externalNeedsInput = session.external === true && session.state === 'needs_input';
  const activity = shownActivityOf(session);
  const latestText = activity?.latestText;
  const content = (
    <>
      <span className="session-entry-line">
        <StateBadge state={session.state} variant="dot" />
        <EntryHeading session={session} />
        {externalNeedsInput && <span className="mono-chip vx-surface-2 session-external">External</span>}
        <StateBadge state={session.state} />
      </span>
      <span className="session-entry-line session-entry-detail">
        {editor ?? (
          <span className={externalNeedsInput ? 'session-entry-label session-entry-permission' : 'session-entry-label'} title={session.label}>
            {externalNeedsInput ? <PermissionText session={session} /> : session.label}
          </span>
        )}
        {!editor && <RenameSlot />}
      </span>
      {session.state === 'working' && session.runningTool && <ToolLine tool={session.runningTool} />}
      {latestText && <LatestTextLine latest={latestText} />}
      {activity?.lastEventAt !== undefined && <StallLine lastEventAt={activity.lastEventAt} waitingFor={activity.waitingFor} />}
      {session.state === 'working' && !session.external && <ProgressBar />}
      <span className="session-entry-line session-entry-metrics">
        <EntryFigures usage={session.usage} environment={session.environment} />
        <RelativeTime className="session-entry-time" iso={session.lastActivity} />
      </span>
    </>
  );
  return (
    <>
      {editor ? (
        <div className={entryClass(session)} aria-current={open ? 'true' : undefined}>
          {content}
        </div>
      ) : (
        <button type="button" className={entryClass(session)} aria-current={open ? 'true' : undefined} onClick={() => onOpen(session.id)}>
          {content}
        </button>
      )}
      {star}
    </>
  );
}

function NeedsInputCard({ session, open, onOpen, editor, star }: EntryProps) {
  const lineId = useId();
  const content = (
    <>
      <span className="session-entry-line">
        <span className="perm-tag">Needs Input</span>
        <EntryHeading session={session} />
      </span>
      <span className="session-entry-line">
        {editor ?? (
          <span className="session-entry-label" title={session.label}>
            {session.label}
          </span>
        )}
        {!editor && <RenameSlot />}
      </span>
      {(session.usage?.context || session.usage?.cost || session.environment !== undefined) && (
        <span className="session-entry-line session-entry-metrics">
          <EntryFigures usage={session.usage} environment={session.environment} />
        </span>
      )}
    </>
  );
  return (
    <div className={open ? 'session-card vx-surface-2 open' : 'session-card vx-surface-2'}>
      {editor ? (
        <div className={entryClass(session)} aria-current={open ? 'true' : undefined} aria-describedby={lineId}>
          {content}
        </div>
      ) : (
        <button
          type="button"
          className={entryClass(session)}
          aria-current={open ? 'true' : undefined}
          aria-describedby={lineId}
          onClick={() => onOpen(session.id)}
        >
          {content}
        </button>
      )}
      {star}
      <span className="session-card-line" id={lineId}>
        <PermissionText session={session} /> · <RelativeTime iso={session.lastActivity} />
      </span>
      <div className="session-card-actions">
        <button type="button" className="button-primary session-card-reply" onClick={() => onOpen(session.id)}>
          Reply
        </button>
      </div>
    </div>
  );
}

interface SessionListProps {
  sessions: readonly SessionSummary[];
  openSessionId: string | null;
  onOpen: (sessionId: string) => void;
  status?: LoadStatus;
  order?: SessionOrder;
  onReorder?: (sessionId: string, groupId: SessionGroupId, index: number) => void;
  onResumed?: (sessionId: string) => void;
}

const sessionKey = (session: SessionSummary) => session.id;

interface DragState {
  sessionId: string;
  groupId: SessionGroupId;
  slot: number | null;
}

export function SessionList({ sessions, openSessionId, onOpen, status = 'ready', order, onReorder, onResumed }: SessionListProps) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const renameButtons = useRef(new Map<string, HTMLButtonElement>());
  const focusAfterRename = useRef<string | null>(null);
  const scrollToEditor = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const present = useListPresence(status === 'loading' ? undefined : sessions, sessionKey);
  const phases = new Map(present.map((entry) => [entry.key, entry.phase]));
  const groups = groupSessions(
    present.map((entry) => entry.item),
    order,
  );
  const { cascadeOf, endCascade } = useListCascade(status === 'loading' ? undefined : groups.flatMap((group) => group.sessions.map(sessionKey)));
  const isStaying = (session: SessionSummary) => phases.get(session.id) !== 'leaving';
  const layout = status === 'loading' ? undefined : groups.map((group) => `${group.id}:${group.sessions.filter(isStaying).map(sessionKey).join(',')}`).join('|');
  const [shownLayout, setShownLayout] = useState(layout);
  // A moved entry is mounted again and would restart its cascade from the start.
  if (layout !== shownLayout) {
    setShownLayout(layout);
    if (shownLayout !== undefined) endCascade();
  }
  const stayingIndex = new Map<string, number>();
  const stayingCount = new Map<SessionGroupId, number>();
  for (const group of groups) {
    const staying = group.sessions.filter(isStaying);
    staying.forEach((session, index) => stayingIndex.set(session.id, index));
    stayingCount.set(group.id, staying.length);
  }
  const draggedGroup =
    drag && groups.find((group) => group.id === drag.groupId && group.sessions.some((session) => session.id === drag.sessionId && isStaying(session)));

  useEffect(() => {
    if (drag && !draggedGroup) setDrag(null);
  }, [drag, draggedGroup]);

  useEffect(() => {
    if (renamingId !== null || focusAfterRename.current === null) return;
    renameButtons.current.get(focusAfterRename.current)?.focus();
    focusAfterRename.current = null;
  }, [renamingId]);

  useEffect(() => {
    if (!scrollToEditor.current) return;
    scrollToEditor.current = false;
    listRef.current?.querySelector('.session-name-editor')?.scrollIntoView({ block: 'nearest' });
  }, [renamingId]);

  const openListed = openSessionId !== null && sessions.some((session) => session.id === openSessionId);
  useSessionCommand(
    'rename',
    () => {
      if (openSessionId === null || renamingId === openSessionId) return;
      scrollToEditor.current = true;
      setRenamingId(openSessionId);
    },
    openListed,
  );

  const endRename = (sessionId: string, end: NameEditorEnd) => {
    if (end !== 'blurred') focusAfterRename.current = sessionId;
    setRenamingId((current) => (current === sessionId ? null : current));
  };
  const endDrag = () => setDrag(null);
  const setSlot = (slot: number | null) => setDrag((current) => (current && current.slot !== slot ? { ...current, slot } : current));
  const dragOverEntry = (event: DragEvent<HTMLLIElement>, entryIndex: number) => {
    const box = event.currentTarget.getBoundingClientRect();
    setSlot(event.clientY < box.top + box.height / 2 ? entryIndex : entryIndex + 1);
  };
  const drop = (event: DragEvent) => {
    if (!drag) return;
    event.preventDefault();
    endDrag();
    if (!draggedGroup || drag.slot === null) return;
    const currentIndex = stayingIndex.get(drag.sessionId) ?? -1;
    onReorder?.(drag.sessionId, draggedGroup.id, drag.slot > currentIndex ? drag.slot - 1 : drag.slot);
  };

  return (
    <div
      ref={listRef}
      className="session-list list-scroll"
      onDragOver={(event) => {
        if (!drag) return;
        event.preventDefault();
        setSlot(null);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setSlot(null);
      }}
      onDrop={drop}
      onDragEnd={endDrag}
    >
      {status === 'error' && <AreaState kind="error" size="compact" title="Connection to the server lost. Reload the page." />}
      {status === 'loading' ? (
        <AreaState kind="loading" size="compact" title="Loading…" />
      ) : present.length === 0 ? (
        status === 'ready' && <AreaState kind="empty" size="compact" title="No sessions." />
      ) : (
        groups.map((group) => (
          <div
            key={group.id}
            className="session-group"
            onDragOver={(event) => {
              if (draggedGroup !== group) return;
              event.preventDefault();
              event.stopPropagation();
            }}
          >
            <h2 className={`section-label session-group-heading session-group-${group.id}`}>{group.title}</h2>
            <ul>
              {group.sessions.map((session) => {
                const Entry = session.state === 'needs_input' && !session.external ? NeedsInputCard : EntryRow;
                const phase = phases.get(session.id);
                const leaving = phase === 'leaving';
                const entryIndex = stayingIndex.get(session.id) ?? -1;
                const inDraggedGroup = draggedGroup === group && !leaving;
                const classes = [
                  'star-host',
                  inDraggedGroup && session.id === drag?.sessionId && 'dragging',
                  inDraggedGroup && drag?.slot === entryIndex && 'drop-before',
                  inDraggedGroup && drag?.slot === entryIndex + 1 && entryIndex === (stayingCount.get(group.id) ?? 0) - 1 && 'drop-after',
                ].filter(Boolean);
                const renaming = session.id === renamingId;
                const cascade = cascadeOf(session.id);
                if (phase === 'entering') classes.push('is-entering');
                if (leaving) classes.push('is-leaving');
                if (cascade) classes.push(cascade.className);
                return (
                  <li
                    key={session.id}
                    ref={(item) => {
                      if (item) item.inert = leaving;
                    }}
                    className={classes.join(' ')}
                    style={cascade?.style}
                    aria-hidden={leaving || undefined}
                    draggable={!renaming && !leaving}
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = 'move';
                      event.dataTransfer.setData('text/plain', session.id);
                      setDrag({ sessionId: session.id, groupId: group.id, slot: null });
                    }}
                    onDragOver={inDraggedGroup ? (event) => dragOverEntry(event, entryIndex) : undefined}
                  >
                    <Entry
                      session={session}
                      open={session.id === openSessionId}
                      onOpen={onOpen}
                      editor={
                        renaming ? (
                          <SessionNameEditor sessionId={session.id} label={session.label} onEnd={(end) => endRename(session.id, end)} />
                        ) : undefined
                      }
                      star={<FavoriteButton sessionId={session.id} favorite={session.favorite === true} hidden={renaming} />}
                    />
                    {session.state === 'ended' && (
                      <EndedEntryActions
                        sessionId={session.id}
                        resumable={session.resumable === true}
                        open={session.id === openSessionId}
                        onResumed={onResumed}
                      />
                    )}
                    <button
                      ref={(button) => {
                        if (button) renameButtons.current.set(session.id, button);
                        else renameButtons.current.delete(session.id);
                      }}
                      type="button"
                      className="entry-rename"
                      aria-label="Rename"
                      title="Rename"
                      hidden={renaming}
                      onClick={() => setRenamingId(session.id)}
                    >
                      <PencilIcon />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}
    </div>
  );
}
