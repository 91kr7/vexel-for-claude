import type { SessionSummary } from './live-session-store';

export function RequestText({ session }: { session: Pick<SessionSummary, 'requestKind' | 'waitingTool'> }) {
  if (session.requestKind === 'question') return <>Claude has a question</>;
  if (session.waitingTool === undefined) return <>Waiting for your input</>;
  return (
    <>
      Permission for <b>{session.waitingTool}</b>
    </>
  );
}
