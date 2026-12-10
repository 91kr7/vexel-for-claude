import { useEffect, useId, useRef, useState } from 'react';
import { Dialog } from '../dialogs/Dialog';
import { ErrorMessage } from '../feedback/ErrorMessage';
import { ProgressIndicator } from '../feedback/ProgressIndicator';
import { FolderIcon } from '../icons/Icons';
import { isWindowsBackend } from '../page-platform';
import { Avatar, folderNameOf } from '../sessions/Avatar';

interface FolderListing {
  path: string;
  parent: string | null;
  folders: string[];
  environment?: string;
}

interface EnvironmentEntry {
  name: string;
  distribution: boolean;
  running?: boolean;
  default?: boolean;
}

interface RecentFolder {
  folder: string;
  environment?: string;
}

const WINDOWS_ENVIRONMENT = 'Windows';

interface FolderChooserProps {
  onStarted: (sessionId: string) => void;
  onCancel: () => void;
}

const ERROR_MESSAGES: Record<string, string> = {
  folder_not_found: 'The folder does not exist.',
  invalid_path: 'Enter an absolute path.',
  folder_not_readable: 'The folder is not readable.',
  invalid_environment: 'Choose an environment.',
};
const LISTING_FAILED = 'Could not read the folder.';
const START_FAILED = 'Could not start the session.';

async function errorMessage(response: Response, fallback: string): Promise<string> {
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  return ERROR_MESSAGES[body?.error ?? ''] ?? fallback;
}

function joinPath(folder: string, name: string): string {
  return folder === '/' ? `/${name}` : `${folder}/${name}`;
}

function recentKey(recent: RecentFolder): string {
  return `${recent.environment ?? ''}:${recent.folder}`;
}

async function loadRecentFolders(): Promise<RecentFolder[]> {
  const response = await fetch('/api/past-sessions');
  if (!response.ok) return [];
  const groups = (await response.json()) as { folder: string; environment?: string; stopped?: true }[];
  const recent = new Map<string, RecentFolder>();
  for (const group of groups) {
    if (group.stopped === true) continue;
    const entry: RecentFolder = { folder: group.folder };
    if (group.environment !== undefined) entry.environment = group.environment;
    recent.set(recentKey(entry), recent.get(recentKey(entry)) ?? entry);
  }
  return [...recent.values()];
}

async function loadEnvironments(): Promise<EnvironmentEntry[]> {
  const response = await fetch('/api/environments');
  return response.ok ? ((await response.json()) as EnvironmentEntry[]) : [];
}

function environmentLabel(entry: EnvironmentEntry): string {
  const marks = [entry.default === true && 'default', entry.distribution && entry.running === false && 'stopped'].filter(Boolean);
  return marks.length === 0 ? entry.name : `${entry.name} (${marks.join(', ')})`;
}

interface FolderRowProps {
  id: string;
  name: string;
  path: string;
  onOpen: () => void;
}

function FolderRow({ id, name, path, onOpen }: FolderRowProps) {
  return (
    <li>
      <button type="button" className="dialog-row list-card" aria-labelledby={`${id}-name`} aria-describedby={`${id}-path`} onClick={onOpen}>
        <span className="dialog-row-icon vx-surface-3">
          <FolderIcon />
        </span>
        <span className="dialog-row-text">
          <span id={`${id}-name`} className="dialog-row-title">
            {name}
          </span>
          <span id={`${id}-path`} className="dialog-row-detail">
            {path}
          </span>
        </span>
      </button>
    </li>
  );
}

export function FolderChooser({ onStarted, onCancel }: FolderChooserProps) {
  const [listing, setListing] = useState<FolderListing | null>(null);
  const [pathInput, setPathInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [listingFolder, setListingFolder] = useState(true);
  const typingCount = useRef(0);
  const browseCount = useRef(0);
  const listRef = useRef<HTMLUListElement>(null);
  const [recentFolders, setRecentFolders] = useState<RecentFolder[]>([]);
  const windowsBackend = isWindowsBackend();
  const [environments, setEnvironments] = useState<EnvironmentEntry[]>([]);
  const [environment, setEnvironment] = useState(WINDOWS_ENVIRONMENT);
  const rowId = useId();

  // A first listing in a stopped distribution starts it: the user picked it.
  const browse = async (path?: string, inEnvironment = environment) => {
    setError(null);
    setListingFolder(true);
    const typingCountAtStart = typingCount.current;
    const browseId = ++browseCount.current;
    try {
      const params = new URLSearchParams();
      if (path !== undefined) params.set('path', path);
      if (windowsBackend && inEnvironment !== WINDOWS_ENVIRONMENT) params.set('environment', inEnvironment);
      const query = params.size === 0 ? '' : `?${params.toString()}`;
      const response = await fetch(`/api/folders${query}`);
      if (typingCount.current !== typingCountAtStart) return;
      if (!response.ok) {
        setError(await errorMessage(response, LISTING_FAILED));
        return;
      }
      const next = (await response.json()) as FolderListing;
      if (typingCount.current !== typingCountAtStart) return;
      setListing(next);
      setPathInput(next.path);
      if (windowsBackend) setEnvironment(next.environment ?? WINDOWS_ENVIRONMENT);
    } catch {
      setError(LISTING_FAILED);
    } finally {
      if (browseCount.current === browseId) setListingFolder(false);
    }
  };

  useEffect(() => {
    void browse();
  }, []);

  useEffect(() => {
    let active = true;
    loadRecentFolders()
      .catch(() => [])
      .then((folders) => {
        if (active) setRecentFolders(folders);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!windowsBackend) return;
    let active = true;
    loadEnvironments()
      .catch(() => [])
      .then((loaded) => {
        if (active) setEnvironments(loaded);
      });
    return () => {
      active = false;
    };
  }, []);

  const chooseRecent = ({ folder, environment: recentEnvironment }: RecentFolder) => {
    typingCount.current += 1;
    setPathInput(folder);
    const target = recentEnvironment ?? WINDOWS_ENVIRONMENT;
    setEnvironment(target);
    void browse(folder, target);
  };

  const chooseEnvironment = (name: string) => {
    typingCount.current += 1;
    setEnvironment(name);
    setListing(null);
    setPathInput('');
    void browse(undefined, name);
  };

  useEffect(() => {
    // The clicked folder button leaves the page with the old listing: keep the focus in the dialog.
    if (document.activeElement === document.body) listRef.current?.querySelector('button')?.focus();
  }, [listing]);

  const start = async () => {
    setError(null);
    setBusy(true);
    try {
      const response = await fetch('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: pathInput.trim(), ...(windowsBackend && { environment }) }),
      });
      if (!response.ok) {
        setError(await errorMessage(response, START_FAILED));
        return;
      }
      const { id } = (await response.json()) as { id: string };
      onStarted(id);
    } catch {
      setError(START_FAILED);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="New Claude Code Session"
      description="Choose the project where Claude Code starts."
      formName="Choose the Project Folder"
      className="folder-chooser"
      primaryLabel="Start Session"
      onPrimary={() => void start()}
      primaryBusy={busy}
      onCancel={onCancel}
    >
      {windowsBackend && environments.length > 1 && (
        <label className="field">
          <span className="field-label">Environment</span>
          <select className="field-input" value={environment} onChange={(event) => chooseEnvironment(event.target.value)}>
            {environments.map((entry) => (
              <option key={entry.name} value={entry.name}>
                {environmentLabel(entry)}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field">
        <span className="field-label">Working Directory Path</span>
        <input
          className="field-input"
          type="text"
          value={pathInput}
          onChange={(event) => {
            typingCount.current += 1;
            setPathInput(event.target.value);
          }}
          onKeyDown={(event) => {
            const typed = pathInput.trim();
            if (event.key === 'Enter' && typed !== listing?.path) {
              event.preventDefault();
              void browse(typed);
            }
          }}
          autoFocus
        />
      </label>
      <div className="dialog-scroll list-scroll">
        {recentFolders.length > 0 && (
          <>
            <p className="section-label dialog-section-heading">Recent</p>
            <div className="dialog-rows" role="radiogroup" aria-label="Recent Projects">
              {recentFolders.map((recent, index) => {
                const { folder } = recent;
                const checked = pathInput.trim() === folder && (recent.environment ?? WINDOWS_ENVIRONMENT) === environment;
                const id = `${rowId}-recent-${index}`;
                return (
                  <label key={recentKey(recent)} className={checked ? 'dialog-row list-card list-active dialog-row-checked' : 'dialog-row list-card'}>
                    <Avatar folder={folder} />
                    <span className="dialog-row-text">
                      <span id={`${id}-name`} className="dialog-row-title">
                        {folderNameOf(folder)}
                      </span>
                      <span id={`${id}-path`} className="dialog-row-detail">
                        {folder}
                      </span>
                    </span>
                    {recent.environment !== undefined && (
                      <span className="mono-chip folder-recent-environment" title={`Environment: ${recent.environment}`}>
                        {recent.environment}
                      </span>
                    )}
                    <input
                      type="radio"
                      className="dialog-radio"
                      name={`${rowId}-recent`}
                      checked={checked}
                      aria-labelledby={`${id}-name`}
                      aria-describedby={`${id}-path`}
                      onChange={() => chooseRecent(recent)}
                    />
                  </label>
                );
              })}
            </div>
          </>
        )}
        <p className="section-label dialog-section-heading">Folders</p>
        <ul className="dialog-rows folder-list" ref={listRef}>
          {listing?.parent != null && (
            <FolderRow id={`${rowId}-parent`} name=".." path={listing.parent} onOpen={() => void browse(listing.parent ?? undefined)} />
          )}
          {listing?.folders.map((name, index) => (
            <FolderRow
              key={name}
              id={`${rowId}-folder-${index}`}
              name={name}
              path={joinPath(listing.path, name)}
              onOpen={() => void browse(joinPath(listing.path, name))}
            />
          ))}
        </ul>
        {listingFolder && <ProgressIndicator />}
      </div>
      {error && <ErrorMessage>{error}</ErrorMessage>}
    </Dialog>
  );
}
