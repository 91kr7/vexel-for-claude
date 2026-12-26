import { type ReactNode, useId, useState } from 'react';
import { ArrowLeftIcon } from '../icons/Icons';
import { ReloadButton } from '../remote/ReloadButton';
import { folderNameOf } from './Avatar';
import type { SessionSummary } from './live-session-store';
import { ContextPill } from './SessionFigures';
import { StateBadge } from './StateBadge';

export type SessionHeaderSummary = Pick<SessionSummary, 'folder' | 'label' | 'state' | 'usage' | 'resumable'>;

function LabelChip({ text }: { text: string }) {
  const tooltipId = useId();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const open = hovered || focused;
  return (
    <span
      className="session-header-label"
      tabIndex={0}
      aria-describedby={open ? tooltipId : undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      <span className="session-header-label-text">{text}</span>
      {open && (
        <span className="session-header-label-tooltip vx-popup-glass" id={tooltipId} role="tooltip">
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
  /** The "⋯" button: the last one, after the reload button. */
  menu?: ReactNode;
  /** Given in the phone layout only. */
  onBackToList?: () => void;
}

export function SessionHeader({ session, actions, leadingActions, notice, line, menu, onBackToList }: SessionHeaderProps) {
  const phone = onBackToList !== undefined;
  const name = session && folderNameOf(session.folder);
  const label = session && (line ?? session.label);
  return (
    <header className="session-header">
      {phone && (
        <button type="button" className="icon-button" aria-label="Back to the List" onClick={onBackToList}>
          <ArrowLeftIcon />
        </button>
      )}
      <div className="session-header-info">
        {session && (
          <>
            <h2 className="session-header-name" title={name}>
              {name}
            </h2>
            <StateBadge state={session.state} variant="chip" />
            {!phone && label && <LabelChip text={label} />}
            {phone && session.usage?.context && <ContextPill context={session.usage.context} />}
          </>
        )}
      </div>
      <div className="session-header-actions">
        {leadingActions}
        {notice}
        {actions}
        {phone && <ReloadButton className="icon-button" />}
        {menu}
      </div>
    </header>
  );
}
