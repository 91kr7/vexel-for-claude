import { Spinner } from '../feedback/ProgressIndicator';
import { RefreshCwIcon } from '../icons/Icons';
import { useInstalledApp } from './installed-app';
import { useSafeReload } from './safe-reload';

export function ReloadButton({ className }: { className: string }) {
  const installed = useInstalledApp();
  const { busy, reload } = useSafeReload();
  if (!installed) return null;
  return (
    <button
      type="button"
      className={`${className} reload-button`}
      aria-label="Reload"
      aria-busy={busy || undefined}
      aria-disabled={busy || undefined}
      // The terminal keeps the focus.
      onMouseDown={(event) => event.preventDefault()}
      onClick={reload}
    >
      {busy ? <Spinner /> : <RefreshCwIcon />}
    </button>
  );
}
