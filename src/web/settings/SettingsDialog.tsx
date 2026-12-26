import { type KeyboardEvent, useId, useRef, useState } from 'react';
import { isDesktopWindow } from '../desktop-bridge';
import { Dialog } from '../dialogs/Dialog';
import type { NewerVersion } from '../newer-version/newer-version-loader';
import { usePhoneLayout } from '../phone-layout';
import type { AccessKind } from '../remote/access-kind';
import type { LookStore } from '../theme/look-store';
import type { ThemeStore } from '../theme/theme-store';
import { LogOutRow } from './LogOutRow';
import { LookSection } from './LookSection';
import { ProcessesSection } from './ProcessesSection';
import { RemoteAccessSection } from './RemoteAccessSection';
import { RemoteNotificationSection } from './RemoteNotificationSection';
import { SettingsPane } from './SettingsPane';
import { ShortcutsSection } from './ShortcutsSection';
import { SoundSection } from './SoundSection';
import { ThemeSection } from './ThemeSection';
import { UpdatesSection } from './UpdatesSection';

export type SettingsTab = 'appearance' | 'shortcuts' | 'processes' | 'remote-access' | 'sound' | 'updates';

const TABS: { tab: SettingsTab; title: string }[] = [
  { tab: 'appearance', title: 'Appearance' },
  { tab: 'shortcuts', title: 'Shortcuts' },
  { tab: 'processes', title: 'Processes' },
  { tab: 'remote-access', title: 'Remote access' },
  { tab: 'updates', title: 'Updates' },
];

const DESKTOP_TABS: { tab: SettingsTab; title: string }[] = [
  ...TABS.slice(0, -1),
  { tab: 'sound', title: 'Notifications' },
  ...TABS.slice(-1),
];

interface SettingsDialogProps {
  initialTab?: SettingsTab;
  accessKind?: AccessKind | null;
  onClose: () => void;
  onLogOut?: () => void;
  themeStore?: ThemeStore;
  lookStore?: LookStore;
  onNewerVersion?: (version: NewerVersion) => void;
}

type SectionProps = Pick<SettingsDialogProps, 'themeStore' | 'lookStore' | 'onNewerVersion' | 'onLogOut'> & { tab: SettingsTab };

function Section({ tab, themeStore, lookStore, onNewerVersion, onLogOut }: SectionProps) {
  if (tab === 'appearance') {
    return (
      <SettingsPane title="Appearance">
        <ThemeSection store={themeStore} />
        <LookSection store={lookStore} />
        {onLogOut && <LogOutRow onLogOut={onLogOut} />}
      </SettingsPane>
    );
  }
  if (tab === 'updates') {
    return (
      <SettingsPane title="Updates">
        <UpdatesSection onNewerVersion={onNewerVersion ?? (() => undefined)} />
      </SettingsPane>
    );
  }
  if (tab === 'processes') return <ProcessesSection />;
  if (tab === 'remote-access') {
    return (
      <SettingsPane title="Remote access">
        <RemoteAccessSection />
      </SettingsPane>
    );
  }
  if (tab === 'sound') {
    return (
      <SettingsPane title="Notifications">
        <SoundSection />
        <RemoteNotificationSection />
      </SettingsPane>
    );
  }
  return <ShortcutsSection />;
}

export function SettingsDialog({ initialTab = 'appearance', accessKind, onClose, onLogOut, themeStore, lookStore, onNewerVersion }: SettingsDialogProps) {
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [tabSwitched, setTabSwitched] = useState(false);
  const tabs = (isDesktopWindow() ? DESKTOP_TABS : TABS).filter(({ tab: id }) => id !== 'remote-access' || accessKind === 'local');
  const horizontal = usePhoneLayout();
  const [nextKey, previousKey] = horizontal ? ['ArrowRight', 'ArrowLeft'] : ['ArrowDown', 'ArrowUp'];
  const baseId = useId();
  const tabRefs = useRef(new Map<SettingsTab, HTMLButtonElement>());
  const tabId = (id: SettingsTab) => `${baseId}-tab-${id}`;
  const panelId = (id: SettingsTab) => `${baseId}-panel-${id}`;

  const choose = (next: SettingsTab) => {
    if (next !== tab) setTabSwitched(true);
    setTab(next);
  };

  const moveTo = (index: number) => {
    const next = tabs[(index + tabs.length) % tabs.length];
    if (!next) return;
    choose(next.tab);
    tabRefs.current.get(next.tab)?.focus();
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === nextKey) moveTo(index + 1);
    else if (event.key === previousKey) moveTo(index - 1);
    else if (event.key === 'Home') moveTo(0);
    else if (event.key === 'End') moveTo(tabs.length - 1);
    else return;
    event.preventDefault();
  };

  return (
    <Dialog title="Settings" onCancel={onClose} className="settings-dialog">
      <div className="settings-layout">
        <div className="settings-menu" role="tablist" aria-label="Settings sections" aria-orientation={horizontal ? 'horizontal' : 'vertical'}>
          {tabs.map(({ tab: id, title }, index) => (
            <button
              key={id}
              ref={(element) => {
                if (element) tabRefs.current.set(id, element);
                else tabRefs.current.delete(id);
              }}
              type="button"
              role="tab"
              id={tabId(id)}
              aria-selected={tab === id}
              aria-controls={panelId(id)}
              tabIndex={tab === id ? 0 : -1}
              autoFocus={tab === id}
              className={tab === id ? 'settings-menu-item selected' : 'settings-menu-item'}
              onClick={() => choose(id)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
            >
              {title}
            </button>
          ))}
        </div>
        {tabs.map(({ tab: id }) => (
          <div
            key={id}
            className={tabSwitched ? 'settings-pane tab-panel-enter' : 'settings-pane'}
            role="tabpanel"
            id={panelId(id)}
            aria-labelledby={tabId(id)}
            hidden={tab !== id}
          >
            {(tab === id || id === 'updates') && (
              <Section tab={id} themeStore={themeStore} lookStore={lookStore} onNewerVersion={onNewerVersion} onLogOut={onLogOut} />
            )}
          </div>
        ))}
      </div>
    </Dialog>
  );
}
