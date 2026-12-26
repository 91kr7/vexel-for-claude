import { type Ref, useState } from 'react';
import { TurnPanel } from '../activity/TurnPanel';
import { TurnPanelButton } from '../activity/TurnPanelButton';
import { GitExplorerButton, hasGitExplorer } from '../git/GitExplorerButton';
import { GitExplorerPanel } from '../git/GitExplorerPanel';
import { ExitPresence } from '../motion/ExitPresence';
import { useRepositoryLookup } from '../git/repository-lookup-store';
import { ErrorMessage } from '../feedback/ErrorMessage';
import { LockIcon } from '../icons/Icons';
import { SessionFooter } from '../sessions/SessionFooter';
import type { SessionSummary } from '../sessions/live-session-store';
import { SessionHeader, type SessionHeaderSummary } from '../sessions/SessionHeader';
import { SessionMenu } from '../sessions/SessionMenu';
import { ConversationBody } from './ConversationBody';
import { ResumeHereButton } from './ResumeHereButton';

export { formatMessageTime } from './ConversationBody';

interface ConversationViewProps {
  sessionId: string;
  session?: SessionHeaderSummary;
  sessions?: readonly SessionSummary[];
  onResumed: (id: string) => void;
  /** Given in the phone layout only. */
  onBackToList?: () => void;
  focusRef?: Ref<{ focus(): void }>;
}

export function ConversationView({ sessionId, session, sessions, onResumed, onBackToList, focusRef }: ConversationViewProps) {
  const apiPath = `/api/external-sessions/${encodeURIComponent(sessionId)}`;
  const [gitRevision, setGitRevision] = useState(0);
  const repository = useRepositoryLookup(session?.folder, gitRevision);
  const [gitOpen, setGitOpen] = useState(false);
  const gitShown = gitOpen && hasGitExplorer(repository);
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

  const phone = onBackToList !== undefined;
  const [resumeError, setResumeError] = useState<string | null>(null);
  const resumeHere = <ResumeHereButton sessionId={sessionId} onResumed={onResumed} ended={session?.state === 'ended'} onError={setResumeError} />;

  return (
    <div className="conversation-view">
      <SessionHeader
        session={session}
        onBackToList={onBackToList}
        actions={
          <>
            {!phone && <GitExplorerButton lookup={repository} open={gitShown} onToggle={toggleGit} />}
            {!phone && <TurnPanelButton open={turnOpen} onToggle={toggleTurn} />}
            {!phone && resumeHere}
          </>
        }
        menu={
          <SessionMenu
            sessionId={sessionId}
            session={session}
            phoneParts={phone ? { onToggleGit: hasGitExplorer(repository) ? toggleGit : undefined, onToggleSubagents: toggleTurn } : undefined}
          />
        }
        notice={
          <span className="mono-chip read-only-chip">
            <LockIcon />
            <span className="button-text">Read-only</span>
          </span>
        }
      />
      {resumeError && <ErrorMessage className="session-alert">{resumeError}</ErrorMessage>}
      <div className="session-workspace">
        <ConversationBody streamPath={`${apiPath}/conversation`} contentPath={`${apiPath}/items`} focusRef={focusRef} />
        {phone && (
          <div className="session-bottom">
            <span className="session-bottom-text">Open in Another Terminal</span>
            {resumeHere}
          </div>
        )}
        <ExitPresence>
          {gitShown && (
            <GitExplorerPanel
              lookup={repository}
              folder={session?.folder}
              onRefresh={refreshGit}
              sessions={sessions}
              onClose={phone ? toggleGit : undefined}
            />
          )}
        </ExitPresence>
        <ExitPresence>{turnOpen && <TurnPanel sessionId={sessionId} onClose={phone ? toggleTurn : undefined} />}</ExitPresence>
      </div>
      {!phone && <SessionFooter session={session} lead="Open in Another Terminal · " />}
    </div>
  );
}
