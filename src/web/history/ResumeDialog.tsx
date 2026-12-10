import { Fragment, useEffect, useId, useRef, useState } from 'react';
import { Dialog } from '../dialogs/Dialog';
import { ErrorMessage } from '../feedback/ErrorMessage';
import { AreaState } from '../feedback/AreaState';
import { HistoryIcon, SearchIcon, StarIcon, TerminalIcon, XIcon } from '../icons/Icons';
import { Avatar } from '../sessions/Avatar';
import { FavoriteButton } from '../sessions/FavoriteButton';
import { RunningElsewhereWarning } from './RunningElsewhereWarning';
import { ExitPresence } from '../motion/ExitPresence';

interface PastSessionEntry {
  id: string;
  label: string;
  lastActivity: string;
  runningElsewhere: boolean;
  favorite?: true;
}

interface PastSessionGroup {
  folder: string;
  sessions: PastSessionEntry[];
  /** "Windows" or a distribution, on a Windows backend. */
  environment?: string;
  /** A stopped distribution, whose history loads when the user opens it. */
  stopped?: true;
}

const LOCAL_ENVIRONMENT = 'Windows';

interface ResumeDialogProps {
  onResumed: (sessionId: string) => void;
  onCancel: () => void;
}

const ERROR_MESSAGES: Record<string, string> = {
  session_not_found: 'The session no longer exists.',
  folder_not_found: 'The project folder does not exist.',
};
const LOAD_FAILED = 'Could not load the past sessions.';
const ENVIRONMENT_LOAD_FAILED = 'Could not load the sessions of this environment.';
const RESUME_FAILED = 'Could not resume the session.';

async function errorMessage(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  return ERROR_MESSAGES[body?.error ?? ''] ?? RESUME_FAILED;
}

function describedBy(id: string, session: PastSessionEntry): string {
  const parts = [`${id}-time`];
  if (session.runningElsewhere) parts.push(`${id}-running`);
  if (session.favorite === true) parts.push(`${id}-favorite`);
  return parts.join(' ');
}

function withFavorite(groups: PastSessionGroup[], sessionId: string, favorite: boolean): PastSessionGroup[] {
  return groups.map((group) => ({
    ...group,
    sessions: group.sessions.map((session) => {
      if (session.id !== sessionId) return session;
      const { favorite: _, ...rest } = session;
      return favorite ? { ...rest, favorite: true } : rest;
    }),
  }));
}

function formatDate(iso: string): string {
  const time = new Date(iso);
  return `${time.toLocaleDateString('en-GB')} ${time.toLocaleTimeString('en-GB')}`;
}

function filterGroups(groups: PastSessionGroup[], query: string, onlyFavorites: boolean): PastSessionGroup[] {
  const text = query.toLowerCase();
  if (text === '' && !onlyFavorites) return groups;
  return groups.flatMap((group) => {
    const folderMatches = group.folder.toLowerCase().includes(text);
    const sessions = group.sessions.filter(
      (session) => (!onlyFavorites || session.favorite === true) && (folderMatches || session.label.toLowerCase().includes(text)),
    );
    return sessions.length > 0 ? [{ ...group, sessions }] : [];
  });
}

function groupKey(group: PastSessionGroup): string {
  return `${group.environment ?? ''}:${group.folder}`;
}

/** The groups under their environment: "Windows" first, then the others in the order of the list. */
function byEnvironment(groups: PastSessionGroup[]): [string | undefined, PastSessionGroup[]][] {
  const sections = new Map<string | undefined, PastSessionGroup[]>();
  if (groups.some((group) => group.environment === LOCAL_ENVIRONMENT)) sections.set(LOCAL_ENVIRONMENT, []);
  for (const group of groups) {
    const section = sections.get(group.environment) ?? [];
    section.push(group);
    sections.set(group.environment, section);
  }
  return [...sections];
}

/** Replaces the stopped group of `environment` with its loaded groups, or with an empty opened group. */
function withEnvironmentLoaded(groups: PastSessionGroup[], environment: string, loaded: PastSessionGroup[]): PastSessionGroup[] {
  const replacement = loaded.length > 0 ? loaded : [{ folder: '', sessions: [], environment }];
  return groups.flatMap((group) => (group.environment === environment && group.stopped === true ? replacement : [group]));
}

function noMatchTitle(query: string, onlyFavorites: boolean): string {
  if (!onlyFavorites) return `No sessions match "${query}".`;
  return query === '' ? 'No favorite sessions.' : `No favorite sessions match "${query}".`;
}

export function ResumeDialog({ onResumed, onCancel }: ResumeDialogProps) {
  const [groups, setGroups] = useState<PastSessionGroup[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [warningFor, setWarningFor] = useState<string | null>(null);
  const [selected, setSelected] = useState<PastSessionEntry | null>(null);
  const [query, setQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [openingEnvironment, setOpeningEnvironment] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const rowId = useId();
  const visibleGroups = groups === null ? null : filterGroups(groups, query, onlyFavorites);

  useEffect(() => {
    let active = true;
    fetch('/api/past-sessions')
      .then(async (response) => {
        if (!response.ok) throw new Error(String(response.status));
        const loaded = (await response.json()) as PastSessionGroup[];
        if (active) setGroups(loaded);
      })
      .catch(() => {
        if (active) setError(LOAD_FAILED);
      });
    return () => {
      active = false;
    };
  }, []);

  const resume = async (pastSessionId: string) => {
    setError(null);
    setBusy(true);
    try {
      const response = await fetch(`/api/past-sessions/${encodeURIComponent(pastSessionId)}/resume`, { method: 'POST' });
      if (!response.ok) {
        setError(await errorMessage(response));
        return;
      }
      const { id } = (await response.json()) as { id: string };
      onResumed(id);
    } catch {
      setError(RESUME_FAILED);
    } finally {
      setBusy(false);
    }
  };

  const applyFilter = (text: string, favoritesOnly: boolean) => {
    setQuery(text);
    setOnlyFavorites(favoritesOnly);
    const stillVisible = filterGroups(groups ?? [], text, favoritesOnly).some((group) =>
      group.sessions.some((session) => session.id === selected?.id),
    );
    if (!stillVisible) setSelected(null);
  };
  const search = (text: string) => applyFilter(text, onlyFavorites);

  // Opening a stopped distribution starts it: the user picked it.
  const openEnvironment = async (environment: string) => {
    setError(null);
    setOpeningEnvironment(environment);
    try {
      const response = await fetch(`/api/past-sessions?environment=${encodeURIComponent(environment)}`);
      if (!response.ok) throw new Error(String(response.status));
      const loaded = (await response.json()) as PastSessionGroup[];
      setGroups((current) => current && withEnvironmentLoaded(current, environment, loaded));
    } catch {
      setError(ENVIRONMENT_LOAD_FAILED);
    } finally {
      setOpeningEnvironment(null);
    }
  };

  const renderGroup = (group: PastSessionGroup) => {
    if (group.stopped === true && group.environment !== undefined) {
      const environment = group.environment;
      const opening = openingEnvironment === environment;
      return (
        <div key={groupKey(group)} className="past-session-stopped">
          <span className="dialog-row-detail">Stopped</span>
          <button
            type="button"
            className="button-neutral"
            disabled={openingEnvironment !== null}
            aria-busy={opening || undefined}
            onClick={() => void openEnvironment(environment)}
          >
            {opening ? 'Starting…' : `Start ${environment} and Load Its Sessions`}
          </button>
        </div>
      );
    }
    if (group.sessions.length === 0) {
      return (
        <p key={groupKey(group)} className="dialog-row-detail past-session-stopped">
          No sessions.
        </p>
      );
    }
    return renderFolderGroup(group);
  };

  const renderFolderGroup = (group: PastSessionGroup) => (
    <section key={groupKey(group)} className="past-session-group" aria-label={group.folder}>
      <h3 className="section-label section-label-path dialog-section-heading" title={group.folder}>
        <span dir="ltr">{group.folder}</span>
      </h3>
      <div className="dialog-rows">
        {group.sessions.map((session) => {
          const checked = selected?.id === session.id;
          const id = `${rowId}-${session.id}`;
          return (
            <div key={session.id} className="past-session-row star-host">
              <label className={checked ? 'dialog-row list-card list-active dialog-row-checked' : 'dialog-row list-card'}>
                <Avatar folder={group.folder} />
                <span className="dialog-row-text">
                  <span className="past-session-heading">
                    <span id={`${id}-label`} className="dialog-row-title">
                      {session.label}
                    </span>
                    <span className="past-session-star-slot" />
                    {session.favorite === true && (
                      <span id={`${id}-favorite`} hidden>
                        Favorite
                      </span>
                    )}
                  </span>
                  <time id={`${id}-time`} className="dialog-row-detail list-number" dateTime={session.lastActivity}>
                    {formatDate(session.lastActivity)}
                  </time>
                  {session.runningElsewhere && (
                    <span id={`${id}-running`} className="status-pill state-needs_input past-session-running">
                      <TerminalIcon />
                      Running in a terminal
                    </span>
                  )}
                </span>
                <input
                  type="radio"
                  className="dialog-radio"
                  name={`${rowId}-session`}
                  checked={checked}
                  disabled={busy}
                  aria-labelledby={`${id}-label`}
                  aria-describedby={describedBy(id, session)}
                  onChange={() => setSelected(session)}
                />
              </label>
              <FavoriteButton
                sessionId={session.id}
                favorite={session.favorite === true}
                pastSession
                onChanged={(favorite) => {
                  setGroups((current) => current && withFavorite(current, session.id, favorite));
                  if (!favorite && onlyFavorites && checked) setSelected(null);
                }}
              />
            </div>
          );
        })}
      </div>
    </section>
  );

  const choose = (session: PastSessionEntry) => {
    if (session.runningElsewhere) setWarningFor(session.id);
    else void resume(session.id);
  };

  return (
    <>
      <Dialog
        title="Resume Session"
        className="resume-dialog"
        primaryLabel="Resume"
        onPrimary={() => {
          if (selected !== null) choose(selected);
        }}
        primaryDisabled={selected === null}
        primaryBusy={busy}
        onCancel={onCancel}
      >
        <div className="resume-search-bar">
          <div className="search-field">
            <SearchIcon />
            <input
              ref={searchRef}
              className="field-input search-field-input"
              type="text"
              value={query}
              placeholder="Search by label or folder"
              aria-label="Search Past Sessions"
              onChange={(event) => search(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.preventDefault();
              }}
              autoFocus
            />
            {query !== '' && (
              <button
                type="button"
                className="search-field-clear"
                aria-label="Clear Search"
                title="Clear Search"
                onClick={() => {
                  search('');
                  searchRef.current?.focus();
                }}
              >
                <XIcon />
              </button>
            )}
          </div>
          <button
            type="button"
            className="favorites-filter"
            aria-label="Only Favorites"
            title="Only Favorites"
            aria-pressed={onlyFavorites}
            onClick={() => applyFilter(query, !onlyFavorites)}
          >
            <StarIcon filled={onlyFavorites} />
          </button>
        </div>
        <div
          className="dialog-scroll list-scroll"
          role={visibleGroups?.length ? 'radiogroup' : undefined}
          aria-label={visibleGroups?.length ? 'Past Sessions' : undefined}
        >
          {groups === null && error === null && <AreaState kind="loading" size="compact" title="Loading…" />}
          {groups?.length === 0 && <AreaState kind="empty" size="compact" icon={<HistoryIcon />} title="No sessions to resume." />}
          {groups?.length !== 0 && visibleGroups?.length === 0 && (
            <AreaState kind="empty" size="compact" icon={<HistoryIcon />} title={noMatchTitle(query, onlyFavorites)} />
          )}
          {visibleGroups !== null &&
            byEnvironment(visibleGroups).map(([environment, sectionGroups]) =>
              environment === undefined ? (
                <Fragment key="">{sectionGroups.map(renderGroup)}</Fragment>
              ) : (
                <section key={environment} className="past-session-environment" aria-label={environment}>
                  <h3 className="section-label past-session-environment-heading">{environment}</h3>
                  {sectionGroups.map(renderGroup)}
                </section>
              ),
            )}
        </div>
        {error && <ErrorMessage>{error}</ErrorMessage>}
      </Dialog>
      <ExitPresence>
        {warningFor !== null && (
          <RunningElsewhereWarning
            onConfirm={() => {
              const pastSessionId = warningFor;
              setWarningFor(null);
              void resume(pastSessionId);
            }}
            onCancel={() => setWarningFor(null)}
          />
        )}
      </ExitPresence>
    </>
  );
}
