import type { SessionSummary } from './live-session-store';

type RequestDetail = Pick<SessionSummary, 'requestKind' | 'waitingTool'>;

/** False when RequestText shows its neutral text. */
export function isRequestKnown({ requestKind, waitingTool }: RequestDetail): boolean {
  return requestKind === 'question' || waitingTool !== undefined;
}

export function RequestText({ session }: { session: RequestDetail }) {
  if (session.requestKind === 'question') return <>Claude has a question</>;
  if (session.waitingTool === undefined) return <>Waiting for your input</>;
  return (
    <>
      Permission for <b>{session.waitingTool}</b>
    </>
  );
}
