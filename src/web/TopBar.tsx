import { isDesktopWindow } from './desktop-bridge';
import { useInstalledVersion } from './installed-version-loader';
import { PlanUsageButton } from './PlanUsageButton';
import { ReloadButton } from './remote/ReloadButton';
import { useLook } from './theme/look-store';
import { WindowButtons } from './WindowButtons';

interface TopBarProps {
  /** Given in the phone layout only: the title of the shown list, in place of the brand text. */
  listTitle?: string;
  planUsageOpen: boolean;
  onTogglePlanUsage: () => void;
}

export function TopBar({ listTitle, planUsageOpen, onTogglePlanUsage }: TopBarProps) {
  const desktop = isDesktopWindow();
  const installedVersion = useInstalledVersion();
  const { look } = useLook();
  const windows11 = look === 'windows11';
  return (
    <header className={desktop ? 'top-bar top-bar-drag' : 'top-bar'}>
      <div className="top-bar-brand">
        {desktop && !windows11 && <WindowButtons look={look} />}
        <span className="logo-mark" aria-hidden="true">
          VX
        </span>
        {listTitle !== undefined ? (
          <h1 className="top-bar-name">{listTitle}</h1>
        ) : (
          <span className="top-bar-wordmark">
            <span className="top-bar-name">Vexel</span>
            <span className="top-bar-suffix">for Claude</span>
            {installedVersion !== null && <span className="top-bar-suffix">v{installedVersion}</span>}
          </span>
        )}
      </div>
      <div className="top-bar-actions">
        <ReloadButton className="icon-button" />
        <PlanUsageButton open={planUsageOpen} onToggle={onTogglePlanUsage} />
        {desktop && windows11 && <WindowButtons look={look} />}
      </div>
    </header>
  );
}
