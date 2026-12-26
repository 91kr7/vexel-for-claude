import { useEffect, useRef } from 'react';
import { ErrorMessage } from '../feedback/ErrorMessage';
import { NAME_MAX_LENGTH, RENAME_FAILED, useSessionRename } from './session-rename';

export type NameEditorEnd = 'saved' | 'cancelled' | 'blurred';

interface SessionNameEditorProps {
  sessionId: string;
  label: string;
  onEnd: (end: NameEditorEnd) => void;
}

export function SessionNameEditor({ sessionId, label, onEnd }: SessionNameEditorProps) {
  const input = useRef<HTMLInputElement>(null);
  const { value, setValue, busy, failed, save } = useSessionRename(sessionId, label, () => onEnd('saved'));

  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);

  return (
    <div className="session-name-editor">
      <input
        ref={input}
        className="session-name-input"
        type="text"
        aria-label="Session Name"
        maxLength={NAME_MAX_LENGTH}
        value={value}
        aria-busy={busy || undefined}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Enter') {
            event.preventDefault();
            void save();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            onEnd('cancelled');
          }
        }}
        onBlur={() => onEnd('blurred')}
      />
      {failed && <ErrorMessage className="session-name-error">{RENAME_FAILED}</ErrorMessage>}
    </div>
  );
}
