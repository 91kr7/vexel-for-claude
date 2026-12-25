import { isDesktopWindow } from './desktop-bridge';
import { useInstalledVersion } from './installed-version-loader';
import { PlanUsageButton } from './PlanUsageButton';
import { ReloadButton } from './remote/ReloadButton';
import { useLook } from './theme/look-store';
import { WindowButtons } from './WindowButtons';

interface TopBarProps {
  planUsageOpen: boolean;
  onTogglePlanUsage: () => void;
}

export function TopBar({ planUsageOpen, onTogglePlanUsage }: TopBarProps) {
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
        <span className="top-bar-wordmark">
          <span className="top-bar-name">Vexel</span>
          <span className="top-bar-suffix">for Claude</span>
          {installedVersion !== null && <span className="top-bar-suffix">v{installedVersion}</span>}
        </span>
      </div>
      <div className="top-bar-actions">
        <ReloadButton className="vx-surface-1 theme-switch" />
        <PlanUsageButton open={planUsageOpen} onToggle={onTogglePlanUsage} />
        {desktop && windows11 && <WindowButtons look={look} />}
      </div>
    </header>
  );
}
