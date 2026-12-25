import { useId, useLayoutEffect, useRef } from 'react';
import { Spinner } from '../feedback/ProgressIndicator';
import { useSafeReload } from './safe-reload';

// A native modal dialog: it covers the other dialogs too, blocks the page under it and gives the focus back at the end.
export function UnreachableMessage() {
  const textId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { busy, reload } = useSafeReload();

  const show = () => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  };

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    show();
    return () => dialog?.close();
  }, []);

  return (
    // The Android back gesture can close a dialog without a `cancel` event to refuse.
    <dialog ref={dialogRef} className="unreachable-message" role="alertdialog" aria-labelledby={textId} onCancel={(event) => event.preventDefault()} onClose={show}>
      <p id={textId}>Cannot reach the PC.</p>
      <button type="button" className="button-primary" aria-busy={busy || undefined} aria-disabled={busy || undefined} onClick={reload}>
        {busy && <Spinner />}
        Try Again
      </button>
    </dialog>
  );
}
