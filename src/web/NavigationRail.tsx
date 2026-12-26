import type { ReactNode, Ref } from 'react';
import { FolderIcon, HistoryIcon, LogOutIcon, PlusIcon, TerminalIcon } from './icons/Icons';
import { SettingsButton } from './SettingsButton';

export type SideView = 'sessions' | 'projects';

interface NavigationRailProps {
  needsInputCount: number;
  onNewSession: () => void;
  onShowSessions: () => void;
  onShowProjects?: () => void;
  onResume: () => void;
  onOpenSettings?: () => void;
  onLogOut?: () => void;
  newSessionRef?: Ref<HTMLButtonElement>;
  shownView?: SideView;
  phone?: boolean;
}

function entry(name: string, icon: ReactNode, onClick: (() => void) | undefined, active = false, badge?: ReactNode) {
  return (
    <button
      key={name}
      type="button"
      className={active ? 'vx-rail-btn active' : 'vx-rail-btn'}
      aria-current={active ? 'page' : undefined}
      aria-label={name}
      onClick={onClick}
    >
      {icon}
      <span>{name}</span>
      {badge}
    </button>
  );
}

export function NavigationRail({
  needsInputCount,
  onNewSession,
  onShowSessions,
  onShowProjects,
  onResume,
  onOpenSettings,
  onLogOut,
  newSessionRef,
  shownView = 'sessions',
  phone = false,
}: NavigationRailProps) {
  const newSession = (
    <button key="New" type="button" className="vx-rail-fab" aria-label="New Claude Code Session" ref={newSessionRef} onClick={onNewSession}>
      <PlusIcon />
      <span className="vx-tooltip vx-popup-glass" aria-hidden="true">
        New Claude Code Session
      </span>
    </button>
  );
  const badge = needsInputCount > 0 && (
    <span className="nav-rail-badge" aria-hidden="true">
      {needsInputCount}
    </span>
  );
  const views = [
    entry('Sessions', <TerminalIcon />, onShowSessions, shownView === 'sessions', badge),
    entry('Projects', <FolderIcon />, onShowProjects, shownView === 'projects'),
  ];
  return (
    <nav className="nav-rail" aria-label="Main Navigation">
      {/* The Tab order follows the place of "+" on screen. */}
      {phone ? [...views, newSession] : [newSession, ...views]}
      {entry('Resume', <HistoryIcon />, onResume)}
      <div className="nav-rail-bottom">
        {onLogOut && entry('Log Out', <LogOutIcon />, onLogOut)}
        <SettingsButton onOpen={() => onOpenSettings?.()} />
      </div>
    </nav>
  );
}
