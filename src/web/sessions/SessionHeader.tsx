import { type ReactNode, useId, useState } from 'react';
import { ArrowLeftIcon } from '../icons/Icons';
import { ReloadButton } from '../remote/ReloadButton';
import { folderNameOf } from './Avatar';
import type { SessionSummary } from './live-session-store';
import { StateBadge } from './StateBadge';

export type SessionHeaderSummary = Pick<SessionSummary, 'folder' | 'label' | 'state' | 'usage'>;

function LineChip({ text }: { text: string }) {
  const tooltipId = useId();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const open = hovered || focused;
  return (
    <span
      className="mono-chip vx-surface-2 session-header-subtitle"
      tabIndex={0}
      aria-describedby={open ? tooltipId : undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <span className="session-header-subtitle-text">{text}</span>
      {open && (
        <span className="session-header-subtitle-tooltip vx-popup-glass" id={tooltipId} role="tooltip">
          {text}
        </span>
      )}
    </span>
  );
}

interface SessionHeaderProps {
  session?: SessionHeaderSummary;
  actions: ReactNode;
  leadingActions?: ReactNode;
  notice?: ReactNode;
  line?: string;
  /** Given in the phone layout only. */
  onBackToList?: () => void;
}

export function SessionHeader({ session, actions, leadingActions, notice, line, onBackToList }: SessionHeaderProps) {
  const name = session && folderNameOf(session.folder);
  const subtitle = session && (line ?? session.label);
  return (
    <header className="session-header">
      <div className="session-header-info">
        {onBackToList && (
          <button type="button" className="session-search-button session-header-back" aria-label="Back to the List" onClick={onBackToList}>
            <ArrowLeftIcon />
          </button>
        )}
        {session && (
          <>
            <h2 className="session-header-name" title={name}>
              {name}
            </h2>
            <StateBadge state={session.state} variant="chip" />
            {subtitle && <LineChip text={subtitle} />}
          </>
        )}
        {onBackToList && <ReloadButton className="session-search-button" />}
      </div>
      <div className="session-header-actions">
        {leadingActions}
        {notice}
        {actions}
      </div>
    </header>
  );
}
