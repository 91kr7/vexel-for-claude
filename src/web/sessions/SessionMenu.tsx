import { type ReactNode, type RefObject, useRef, useState } from 'react';
import { Spinner } from '../feedback/ProgressIndicator';
import { CircleStopIcon, EllipsisIcon, GitBranchIcon, NetworkIcon, RotateCwIcon, SearchIcon, StopIcon } from '../icons/Icons';
import { ActionMenu, MenuItem, MenuRow } from '../menu/ActionMenu';
import { ExitPresence } from '../motion/ExitPresence';
import { useInstalledApp } from '../remote/installed-app';
import { useSafeReload } from '../remote/safe-reload';
import { sendSessionCommand } from '../shortcut-channel';
import { folderNameOf } from './Avatar';
import { RenameSessionDialog } from './RenameSessionDialog';
import { TokensAndCost } from './SessionFigures';
import type { SessionHeaderSummary } from './SessionHeader';

/** What the header of the phone layout does not show. */
export interface PhoneMenuParts {
  /** Absent when the session has nothing to interrupt. */
  onInterrupt?: (() => void) | undefined;
  onSearch?: () => void;
  /** Absent when the session has no Git button. */
  onToggleGit?: (() => void) | undefined;
  onOpenSubagents?: () => void;
  textSize?: ReactNode;
}

interface SessionMenuProps {
  sessionId: string;
  session?: SessionHeaderSummary;
  /** Given for a hosted session only: whether its stop runs. */
  stopping?: boolean;
  /** Given in the phone layout only. */
  phoneParts?: PhoneMenuParts | undefined;
  /** Gets the "⋯" button. */
  buttonRef?: RefObject<HTMLButtonElement>;
}

export function SessionMenu({ sessionId, session, stopping, phoneParts, buttonRef: givenRef }: SessionMenuProps) {
  const ownRef = useRef<HTMLButtonElement>(null);
  const buttonRef = givenRef ?? ownRef;
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const usage = session?.usage;
  const canStop = stopping !== undefined && session?.state !== 'ended';
  const stopRuns = canStop && stopping;
  const installedApp = useInstalledApp();
  const { busy: reloading, reload } = useSafeReload();
  const busy = stopRuns || reloading;

  // The name editor of the card, or the window when no card is on screen.
  const rename = () => {
    if (phoneParts || !sendSessionCommand('rename')) setRenaming(true);
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="icon-button session-menu-button"
        aria-label="More actions"
        title="More actions"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-busy={busy || undefined}
        onClick={() => setOpen(true)}
      >
        {busy ? <Spinner /> : <EllipsisIcon />}
      </button>
      <ExitPresence>
        {open && (
          <ActionMenu title={session ? folderNameOf(session.folder) : 'Session'} buttonRef={buttonRef} onClose={() => setOpen(false)}>
            {phoneParts && session && (
              <div className="session-menu-place">
                {session.label && <p className="session-menu-label">{session.label}</p>}
                <p className="session-menu-path">{session.folder}</p>
              </div>
            )}
            {phoneParts?.onInterrupt && (
              <MenuItem icon={<CircleStopIcon />} onChoose={phoneParts.onInterrupt}>
                Interrupt
              </MenuItem>
            )}
            {phoneParts?.onSearch && (
              <MenuItem icon={<SearchIcon />} onChoose={phoneParts.onSearch}>
                Search
              </MenuItem>
            )}
            {phoneParts?.onToggleGit && (
              <MenuItem icon={<GitBranchIcon />} onChoose={phoneParts.onToggleGit}>
                Git changes
              </MenuItem>
            )}
            {phoneParts?.onOpenSubagents && (
              <MenuItem icon={<NetworkIcon />} onChoose={phoneParts.onOpenSubagents}>
                Subagents
              </MenuItem>
            )}
            {phoneParts?.textSize && <MenuRow label="Text size">{phoneParts.textSize}</MenuRow>}
            {phoneParts && (usage?.tokens || usage?.cost) && (
              <MenuRow label="Tokens and cost">
                <TokensAndCost usage={usage} />
              </MenuRow>
            )}
            {phoneParts && installedApp && (
              <MenuItem icon={<RotateCwIcon />} busy={reloading} onChoose={reload}>
                Reload
              </MenuItem>
            )}
            <MenuItem disabled={!session} onChoose={rename}>
              Rename session
            </MenuItem>
            {canStop && (
              <MenuItem danger icon={<StopIcon />} busy={stopRuns} onChoose={() => sendSessionCommand('stop')}>
                Terminate session
              </MenuItem>
            )}
          </ActionMenu>
        )}
      </ExitPresence>
      <ExitPresence>
        {renaming && session && <RenameSessionDialog sessionId={sessionId} label={session.label} onClose={() => setRenaming(false)} />}
      </ExitPresence>
    </>
  );
}
