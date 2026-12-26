import { Dialog } from '../dialogs/Dialog';
import { ErrorMessage } from '../feedback/ErrorMessage';
import { NAME_MAX_LENGTH, RENAME_FAILED, useSessionRename } from './session-rename';

interface RenameSessionDialogProps {
  sessionId: string;
  label: string;
  onClose: () => void;
}

export function RenameSessionDialog({ sessionId, label, onClose }: RenameSessionDialogProps) {
  const { value, setValue, busy, failed, save } = useSessionRename(sessionId, label, onClose);
  return (
    <Dialog title="Rename session" primaryLabel="Rename" onPrimary={() => void save()} primaryBusy={busy} onCancel={onClose}>
      <input
        className="field-input rename-session-input"
        type="text"
        aria-label="Session Name"
        autoComplete="off"
        maxLength={NAME_MAX_LENGTH}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onFocus={(event) => event.target.select()}
        autoFocus
      />
      {failed && <ErrorMessage>{RENAME_FAILED}</ErrorMessage>}
    </Dialog>
  );
}
