import { LogOutIcon } from '../icons/Icons';

export function LogOutRow({ onLogOut }: { onLogOut: () => void }) {
  return (
    <button type="button" className="settings-row settings-action-row" onClick={onLogOut}>
      <LogOutIcon />
      Log Out
    </button>
  );
}
