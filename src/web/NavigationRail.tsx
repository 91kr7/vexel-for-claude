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
  /** The list of `shownView` is hidden: its entry is not active. */
  listHidden?: boolean;
  /** Gets the entry of `shownView`. */
  shownViewRef?: Ref<HTMLButtonElement>;
  phone?: boolean;
}

interface ViewEntry {
  active: boolean;
  expanded: boolean | undefined;
  buttonRef: Ref<HTMLButtonElement> | undefined;
  badge?: ReactNode;
}

function entry(name: string, icon: ReactNode, onClick: (() => void) | undefined, view?: ViewEntry) {
  const active = view?.active === true;
  return (
    <button
      key={name}
      ref={view?.buttonRef}
      type="button"
      className={active ? 'vx-rail-btn active' : 'vx-rail-btn'}
      aria-current={active ? 'page' : undefined}
      aria-expanded={view?.expanded}
      aria-label={name}
      onClick={onClick}
    >
      {icon}
      <span>{name}</span>
      {view?.badge}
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
  listHidden = false,
  shownViewRef,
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
  const viewEntry = (view: SideView): ViewEntry => {
    const active = view === shownView && !listHidden;
    return { active, expanded: phone ? undefined : active, buttonRef: view === shownView ? shownViewRef : undefined };
  };
  const views = [
    entry('Sessions', <TerminalIcon />, onShowSessions, { ...viewEntry('sessions'), badge }),
    entry('Projects', <FolderIcon />, onShowProjects, viewEntry('projects')),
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
