import { type CSSProperties, type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useDesktopBridge } from './desktop-bridge';
import { EmptyState } from './EmptyState';
import { ConversationView } from './external/ConversationView';
import { FolderChooser } from './folders/FolderChooser';
import { pageProjectListStore, type Project } from './folders/project-list-store';
import type { ProjectFilter } from './folders/ProjectFilterBar';
import { ProjectList } from './folders/ProjectList';
import { SessionNameDialog } from './folders/SessionNameDialog';
import { HideListButton } from './HideListButton';
import { ResumeDialog } from './history/ResumeDialog';
import { ListPanelEdge } from './ListPanelEdge';
import { useListHidden } from './list-hidden-state';
import { listWidthLimit, pageListWidthStore, shownListWidth, useListWidth } from './list-width-store';
import { NavigationRail, type SideView } from './NavigationRail';
import { useNeedsInputSound } from './needs-input-sound';
import { NeedsInputSnackbar, useNeedsInputSnackbar } from './NeedsInputSnackbar';
import { NewerVersionNotice } from './newer-version/NewerVersionNotice';
import { type NewerVersion, useNewerVersion } from './newer-version/newer-version-loader';
import { PlanUsagePopover } from './plan-usage/PlanUsagePopover';
import { usePlanUsage } from './plan-usage/plan-usage-store';
import { usePhoneLayout } from './phone-layout';
import { type AccessKind, logOut, useAccessKind } from './remote/access-kind';
import { useInstalledAppRule } from './remote/installed-app';
import { usePortraitRequest } from './remote/portrait-request';
import { useReachCheck } from './remote/reach-check';
import { UnreachableMessage } from './remote/UnreachableMessage';
import { useWakeSignal } from './remote/wake-signal';
import { type SettingsTab, SettingsDialog } from './settings/SettingsDialog';
import { ShortMessageToast, useShortMessage } from './ShortMessageToast';
import { countNeedsInput, NeedsInputCounter } from './sessions/NeedsInputCounter';
import { SessionFilterBar } from './sessions/SessionFilterBar';
import { SessionList } from './sessions/SessionList';
import { SessionView } from './sessions/SessionView';
import { useRequestFollower } from './sessions/request-follower';
import { type SessionSummary, useLiveSessions } from './sessions/live-session-store';
import { sessionToOpen } from './sessions/navigation-targets';
import type { SessionFilter } from './sessions/session-filter';
import { useSessionOrder } from './sessions/session-order-store';
import { sendSessionCommand } from './shortcut-channel';
import { useShortcutKeys } from './shortcut-keys';
import type { ShortcutCommand } from './shortcut-map';
import { useStatusBarColor } from './theme/status-bar-color';
import { pageThemeStore } from './theme/theme-store';
import { TopBar } from './TopBar';
import { useVisibleHeight } from './visible-height';
import { ExitPresence, motionDurationMs } from './motion/ExitPresence';

function subscribeToWindowResize(listener: () => void): () => void {
  window.addEventListener('resize', listener);
  return () => window.removeEventListener('resize', listener);
}

function useWindowWidth(): number {
  return useSyncExternalStore(subscribeToWindowResize, () => window.innerWidth, () => Number.POSITIVE_INFINITY);
}

function useManifestLink(accessKind: AccessKind | null): void {
  useEffect(() => {
    if (accessKind !== 'remote') return;
    const link = document.createElement('link');
    link.rel = 'manifest';
    link.href = '/manifest.webmanifest';
    document.head.append(link);
    return () => link.remove();
  }, [accessKind]);
}

type ListMotion = 'entering' | 'leaving';

// The slide of the list panel after the user hides or shows it. None at page load, and none with reduced motion.
function useListMotion(): [motion: ListMotion | null, start: (motion: ListMotion) => void] {
  const [running, setRunning] = useState<{ motion: ListMotion; ms: number } | null>(null);
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => setRunning(null), running.ms);
    return () => clearTimeout(timer);
  }, [running]);
  const start = (motion: ListMotion) => {
    const ms = motionDurationMs(motion === 'entering' ? '--motion-duration-enter' : '--motion-duration-exit');
    setRunning(ms > 0 ? { motion, ms } : null);
  };
  return [running?.motion ?? null, start];
}

interface ListPanelProps {
  panelRef: RefObject<HTMLElement>;
  phone: boolean;
  hidden: boolean;
  motion: ListMotion | null;
  children: ReactNode;
}

function ListPanel({ panelRef, phone, hidden, motion, children }: ListPanelProps) {
  const store = pageListWidthStore();
  const width = useListWidth(store);
  const windowWidth = useWindowWidth();
  const shownWidth = shownListWidth(width, windowWidth);
  const leaving = motion === 'leaving';
  useLayoutEffect(() => {
    if (panelRef.current) panelRef.current.inert = leaving;
  }, [panelRef, leaving]);
  return (
    <section
      className={motion ? `list-panel is-${motion}` : 'list-panel'}
      aria-label="Session List"
      ref={panelRef}
      hidden={hidden}
      style={phone ? undefined : ({ width: shownWidth, '--list-panel-width': `${shownWidth}px` } as CSSProperties)}
    >
      {children}
      {!phone && (
        <ListPanelEdge
          width={shownWidth}
          maxWidth={listWidthLimit(windowWidth)}
          onPreview={(next) => store.preview(next)}
          onCommit={(next) => store.commit(next)}
        />
      )}
    </section>
  );
}

type MainView = { kind: 'empty' } | { kind: 'hosted' | 'external'; sessionId: string };

const mainViewKey = (view: MainView) => (view.kind === 'empty' ? 'empty' : `${view.kind}:${view.sessionId}`);

// The view that fades out after a switch. A switch during a cross-fade ends it: no view leaves then.
function useLeavingMainView(view: MainView): MainView | null {
  const [shown, setShown] = useState(view);
  const [leaving, setLeaving] = useState<{ view: MainView; ms: number } | null>(null);
  if (mainViewKey(shown) !== mainViewKey(view)) {
    setShown(view);
    const ms = Math.max(motionDurationMs('--motion-duration-enter'), motionDurationMs('--motion-duration-exit'));
    setLeaving(leaving === null && ms > 0 ? { view: shown, ms } : null);
  }
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(null), leaving.ms);
    return () => clearTimeout(timer);
  }, [leaving]);
  return leaving?.view ?? null;
}

function MainViewLayer({ state, children }: { state: 'shown' | 'entering' | 'leaving'; children: ReactNode }) {
  const layerRef = useRef<HTMLDivElement>(null);
  const leaving = state === 'leaving';
  useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.inert = leaving;
    if (leaving && document.activeElement instanceof HTMLElement && layer.contains(document.activeElement)) document.activeElement.blur();
  }, [leaving]);
  const className = state === 'shown' ? 'main-view' : `main-view is-${state}`;
  return (
    <div className={className} ref={layerRef} aria-hidden={leaving || undefined}>
      {children}
    </div>
  );
}

export function AppLayout() {
  const [openSessionId, setOpenSessionId] = useState<string | null>(null);
  const [openIsExternal, setOpenIsExternal] = useState(false);
  const phone = usePhoneLayout();
  // Phone layout only: the list covers the open session, which stays open.
  const [listOverSession, setListOverSession] = useState(false);
  const phoneView = openSessionId === null || listOverSession ? 'list' : 'session';
  const [choosingFolder, setChoosingFolder] = useState(false);
  const [namingProject, setNamingProject] = useState<Project | null>(null);
  const [resuming, setResuming] = useState(false);
  const [sideView, setSideView] = useState<SideView>('sessions');
  const [savedListHidden, setListHidden] = useListHidden();
  const listHidden = savedListHidden && !phone;
  const [savedListMotion, startListMotion] = useListMotion();
  const listMotion = phone ? null : savedListMotion;
  // The list stays on the page until the end of its slide.
  const listGone = listHidden && listMotion !== 'leaving';
  const [sessionFilter, setSessionFilter] = useState<SessionFilter>('all');
  const [projectFilter, setProjectFilter] = useState<ProjectFilter>('all');
  const [focusRequest, setFocusRequest] = useState<{ view: SideView } | null>(null);
  const [projectsOpening, setProjectsOpening] = useState(0);
  const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null);
  const [showingPlanUsage, setShowingPlanUsage] = useState(false);
  const planUsage = usePlanUsage(showingPlanUsage);
  const launchNewerVersion = useNewerVersion();
  const [checkedNewerVersion, setCheckedNewerVersion] = useState<NewerVersion | null>(null);
  const newerVersion = checkedNewerVersion ?? launchNewerVersion;
  const [updateNoticeClosed, setUpdateNoticeClosed] = useState(false);
  const listPanelRef = useRef<HTMLElement>(null);
  const shownViewRef = useRef<HTMLButtonElement>(null);
  const newSessionRef = useRef<HTMLButtonElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const mainViewRef = useRef<{ focus(): void }>(null);
  const focusMainViewAfterOpen = useRef(false);
  const shortMessage = useShortMessage();
  const { sessions, status } = useLiveSessions();
  const requests = useRequestFollower(sessions, status);
  const accessKind = useAccessKind(status);
  useWakeSignal(accessKind);
  useManifestLink(accessKind);
  const installedApp = useInstalledAppRule(accessKind);
  const unreachable = useReachCheck(installedApp);
  useVisibleHeight(phone || installedApp);
  usePortraitRequest(installedApp);
  useStatusBarColor(phone ? phoneView : 'list');
  const { order: sessionOrder, move: moveSession } = useSessionOrder(sessions, status);
  const snackbarSession = useNeedsInputSnackbar(sessions, status, openSessionId);
  const lastOpenSummary = useRef<SessionSummary | undefined>(undefined);
  const listedSummary = sessions.find((session) => session.id === openSessionId);
  if (listedSummary) lastOpenSummary.current = listedSummary;
  const lastSummary = listedSummary ?? (lastOpenSummary.current?.id === openSessionId ? lastOpenSummary.current : undefined);
  const [previousStatus, setPreviousStatus] = useState(status);
  const [endedWhileAwayId, setEndedWhileAwayId] = useState<string | null>(null);
  if (status !== previousStatus) {
    setPreviousStatus(status);
    if (previousStatus === 'error' && status === 'ready' && !listedSummary && lastSummary) setEndedWhileAwayId(openSessionId);
  }
  const openEndedWhileAway = endedWhileAwayId === openSessionId && !listedSummary && lastSummary !== undefined;
  const openSummary = openEndedWhileAway ? { ...lastSummary, state: 'ended' as const } : lastSummary;
  const leftListId = !openEndedWhileAway && !listedSummary && openSummary !== undefined ? openSessionId : null;
  useEffect(() => {
    if (leftListId !== null) setOpenSessionId((current) => (current === leftListId ? null : current));
  }, [leftListId]);
  // Called for a session started or resumed in this page.
  const openHosted = (sessionId: string) => {
    setSessionFilter('all');
    setListOverSession(false);
    setOpenSessionId(sessionId);
    setOpenIsExternal(false);
  };
  const openFromList = (sessionId: string) => {
    setListOverSession(false);
    setOpenSessionId(sessionId);
    setOpenIsExternal(sessions.find((session) => session.id === sessionId)?.external === true);
  };
  const mainView: MainView = openSessionId === null ? { kind: 'empty' } : { kind: openIsExternal ? 'external' : 'hosted', sessionId: openSessionId };
  const leavingMainView = useLeavingMainView(mainView);
  useDesktopBridge(openSessionId, (sessionId) => {
    if (sessions.some((session) => session.id === sessionId)) openFromList(sessionId);
  });
  useNeedsInputSound();

  const snackbar = snackbarSession && <NeedsInputSnackbar session={snackbarSession} onOpen={openFromList} />;

  const focusList = () => {
    const list = listPanelRef.current?.querySelector('.session-list');
    const target =
      list?.querySelector<HTMLElement>('[aria-current="true"]') ?? list?.querySelector<HTMLElement>('button:not(:disabled)') ?? newSessionRef.current;
    target?.focus({ focusVisible: true });
  };

  const endLogin = async () => {
    if (!(await logOut())) shortMessage.show('Could not log out. Try again.');
  };
  const onLogOut = accessKind === 'remote' ? () => void endLogin() : undefined;

  const showList = () => {
    setListOverSession(true);
    if (phone) return;
    if (listHidden) startListMotion('entering');
    setListHidden(false);
  };

  const hideList = () => {
    if (listPanelRef.current?.contains(document.activeElement)) shownViewRef.current?.focus();
    startListMotion('leaving');
    setListHidden(true);
  };

  const showSessions = () => {
    showList();
    setSideView('sessions');
    setFocusRequest({ view: 'sessions' });
  };

  const showProjects = () => {
    showList();
    setSideView('projects');
    // On the PC the list hides and comes back with its search text.
    if (phone) setProjectsOpening((count) => count + 1);
    pageProjectListStore().load();
    setFocusRequest({ view: 'projects' });
  };

  const pressEntry = (view: SideView) => {
    if (!phone && !listHidden && sideView === view) hideList();
    else if (view === 'sessions') showSessions();
    else showProjects();
  };

  useEffect(() => {
    if (focusRequest === null) return;
    if (focusRequest.view === 'sessions') focusList();
    else listPanelRef.current?.querySelector<HTMLElement>('.project-row')?.focus({ focusVisible: true });
  }, [focusRequest]);

  useEffect(() => {
    if (!focusMainViewAfterOpen.current) return;
    focusMainViewAfterOpen.current = false;
    mainViewRef.current?.focus();
  }, [openSessionId, openIsExternal]);

  useShortcutKeys((command: ShortcutCommand) => {
    if (command.kind === 'focus-list') showSessions();
    else if (command.kind === 'focus-main-view') mainViewRef.current?.focus();
    else if (command.kind === 'new-session') setChoosingFolder(true);
    else if (command.kind === 'resume-history') setResuming(true);
    else if (command.kind === 'toggle-theme') pageThemeStore().toggle();
    else if (command.kind === 'open-shortcut-settings') setSettingsTab('shortcuts');
    else if (command.kind === 'session-command') sendSessionCommand(command.command);
    else {
      const sessionId = sessionToOpen(sessions, sessionOrder, openSessionId, command.target);
      if (sessionId === null) {
        if (command.target.kind === 'next-needs-input') shortMessage.show('No session needs input');
      } else if (sessionId !== openSessionId) {
        focusMainViewAfterOpen.current = mainRef.current?.contains(document.activeElement) === true;
        openFromList(sessionId);
      }
    }
  });

  const onBackToList = phone ? () => setListOverSession(true) : undefined;

  const renderMainView = (view: MainView, current: boolean) => {
    if (view.kind === 'empty') return <EmptyState onNewSession={() => setChoosingFolder(true)} onResumeSession={() => setResuming(true)} />;
    const session = current ? openSummary : sessions.find((summary) => summary.id === view.sessionId);
    const focusRef = current ? mainViewRef : undefined;
    return view.kind === 'external' ? (
      <ConversationView
        sessionId={view.sessionId}
        session={session}
        sessions={sessions}
        onResumed={openHosted}
        onBackToList={onBackToList}
        focusRef={focusRef}
      />
    ) : (
      <SessionView
        sessionId={view.sessionId}
        session={session}
        sessions={sessions}
        onLeaveTerminal={showSessions}
        onResumed={openHosted}
        onBackToList={onBackToList}
        focusRef={focusRef}
      />
    );
  };

  const sessionList = (
    <SessionList
      sessions={sessions}
      status={status}
      requests={requests}
      filter={sessionFilter}
      order={sessionOrder}
      onReorder={moveSession}
      onResumed={openHosted}
      openSessionId={openSessionId}
      onOpen={openFromList}
      listHidden={listGone}
      onHiddenError={shortMessage.show}
    />
  );

  return (
    <div className="app" data-phone-view={phone ? phoneView : undefined}>
      <TopBar
        listTitle={phone ? (sideView === 'projects' ? 'Projects' : 'Sessions') : undefined}
        planUsageOpen={showingPlanUsage}
        onTogglePlanUsage={() => setShowingPlanUsage((showing) => !showing)}
      />
      <ExitPresence>{showingPlanUsage && <PlanUsagePopover state={planUsage} onClose={() => setShowingPlanUsage(false)} />}</ExitPresence>
      <div className="app-body">
        <NavigationRail
          needsInputCount={countNeedsInput(sessions)}
          onNewSession={() => setChoosingFolder(true)}
          onShowSessions={() => pressEntry('sessions')}
          onShowProjects={() => pressEntry('projects')}
          onResume={() => setResuming(true)}
          onOpenSettings={() => setSettingsTab('appearance')}
          onLogOut={phone ? undefined : onLogOut}
          newSessionRef={newSessionRef}
          shownView={sideView}
          listHidden={listHidden}
          shownViewRef={shownViewRef}
          phone={phone}
        />
        <ListPanel panelRef={listPanelRef} phone={phone} hidden={listGone} motion={listMotion}>
          {sideView === 'projects' ? (
            <ProjectList
              key={projectsOpening}
              filter={projectFilter}
              onFilter={setProjectFilter}
              onChoose={setNamingProject}
              onResume={() => setResuming(true)}
              onHide={hideList}
            />
          ) : listGone ? null : (
            <>
              <div className="list-panel-title">
                <h1 className="list-panel-heading">Sessions</h1>
                <HideListButton onHide={hideList} />
              </div>
              <NeedsInputCounter sessions={sessions} />
              <SessionFilterBar sessions={status === 'loading' ? undefined : sessions} filter={sessionFilter} onChoose={setSessionFilter} />
              {sessionList}
            </>
          )}
        </ListPanel>
        {listGone && sessionList}
        <main className="session-area" ref={mainRef}>
          {leavingMainView && (
            <MainViewLayer key={mainViewKey(leavingMainView)} state="leaving">
              {renderMainView(leavingMainView, false)}
            </MainViewLayer>
          )}
          <MainViewLayer key={mainViewKey(mainView)} state={leavingMainView ? 'entering' : 'shown'}>
            {renderMainView(mainView, true)}
          </MainViewLayer>
        </main>
      </div>
      <ExitPresence>{snackbar}</ExitPresence>
      <ExitPresence>
        {newerVersion && !updateNoticeClosed && <NewerVersionNotice version={newerVersion} onClose={() => setUpdateNoticeClosed(true)} />}
      </ExitPresence>
      <ExitPresence>{shortMessage.text !== null && <ShortMessageToast text={shortMessage.text} />}</ExitPresence>
      <ExitPresence>
        {choosingFolder && (
          <FolderChooser
            onStarted={(sessionId) => {
              setChoosingFolder(false);
              openHosted(sessionId);
            }}
            onCancel={() => setChoosingFolder(false)}
          />
        )}
      </ExitPresence>
      <ExitPresence>
        {namingProject && (
          <SessionNameDialog
            project={namingProject}
            onStarted={(sessionId) => {
              setNamingProject(null);
              openHosted(sessionId);
            }}
            onCancel={() => setNamingProject(null)}
          />
        )}
      </ExitPresence>
      <ExitPresence>
        {resuming && (
          <ResumeDialog
            onResumed={(sessionId) => {
              setResuming(false);
              openHosted(sessionId);
            }}
            onCancel={() => setResuming(false)}
          />
        )}
      </ExitPresence>
      <ExitPresence>
        {settingsTab !== null && (
          <SettingsDialog
            initialTab={settingsTab}
            accessKind={accessKind}
            onClose={() => setSettingsTab(null)}
            onLogOut={phone ? onLogOut : undefined}
            onNewerVersion={(version) => {
              setCheckedNewerVersion(version);
              setUpdateNoticeClosed(false);
            }}
          />
        )}
      </ExitPresence>
      {unreachable && <UnreachableMessage />}
    </div>
  );
}
