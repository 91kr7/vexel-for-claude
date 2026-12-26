import { type FormEvent, useEffect, useRef } from 'react';
import { ErrorMessage } from '../feedback/ErrorMessage';
import { ArrowUpIcon, CircleAlertIcon } from '../icons/Icons';
import type { OpenRequest } from './live-session-store';
import { pageMessageDraftStore, useMessageDraft } from './message-draft-store';

interface MessageFieldProps {
  sessionId: string;
  openRequest: OpenRequest | undefined;
  onSent: () => void;
}

export function MessageField({ sessionId, openRequest, onSent }: MessageFieldProps) {
  const store = pageMessageDraftStore();
  const { text, sending, problem } = useMessageDraft(sessionId, store);
  const waited = useRef(openRequest !== undefined);

  useEffect(() => {
    if (waited.current && openRequest === undefined) store.release(sessionId);
    waited.current = openRequest !== undefined;
  }, [openRequest, sessionId, store]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await store.send(sessionId)) onSent();
  };

  return (
    <form className="message-form" onSubmit={(event) => void submit(event)}>
      {problem?.kind === 'failed' && <ErrorMessage className="message-problem">{problem.text}</ErrorMessage>}
      {problem?.kind === 'held' && (
        <p className="error-message message-problem message-held" role="alert">
          <CircleAlertIcon />
          {problem.text}
        </p>
      )}
      <div className="message-row">
        <input
          type="text"
          className="message-input"
          aria-label="Message Claude"
          placeholder="Message Claude"
          autoComplete="off"
          enterKeyHint="send"
          value={text}
          readOnly={sending}
          onChange={(event) => store.write(sessionId, event.target.value)}
        />
        <button
          type="submit"
          className="button-primary message-send"
          aria-label="Send"
          aria-disabled={sending}
          // The focus, and so the on-screen keyboard, stays where it is.
          onMouseDown={(event) => event.preventDefault()}
        >
          <ArrowUpIcon />
        </button>
      </div>
    </form>
  );
}
