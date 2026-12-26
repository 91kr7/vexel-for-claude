import { type FormEvent, type Ref, useEffect, useImperativeHandle, useRef } from 'react';
import { ErrorMessage } from '../feedback/ErrorMessage';
import { ArrowUpIcon, CircleAlertIcon } from '../icons/Icons';
import { pageMessageDraftStore, useMessageDraft } from './message-draft-store';

interface MessageFieldProps {
  sessionId: string;
  /** Claude waits for an answer, or shows a panel. */
  held: boolean;
  onSent: () => void;
  focusRef?: Ref<{ focus(): void }>;
}

export function MessageField({ sessionId, held, onSent, focusRef }: MessageFieldProps) {
  const store = pageMessageDraftStore();
  const { text, sending, problem } = useMessageDraft(sessionId, store);
  const wasHeld = useRef(held);
  const inputRef = useRef<HTMLInputElement>(null);

  const focus = () => {
    const input = inputRef.current;
    input?.focus();
    input?.setSelectionRange(input.value.length, input.value.length);
  };
  useImperativeHandle(focusRef, () => ({ focus }), []);

  useEffect(() => {
    if (wasHeld.current && !held) store.release(sessionId);
    wasHeld.current = held;
  }, [held, sessionId, store]);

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
          ref={inputRef}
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
