import type { KeyboardEvent } from 'react';
import { Dialog } from '../dialogs/Dialog';
import { ProgressIndicator } from '../feedback/ProgressIndicator';
import { XIcon } from '../icons/Icons';
import { useLeaving } from '../motion/ExitPresence';
import { usePhoneLayout } from '../phone-layout';
import { PlanLimitRow } from './PlanLimitRow';
import type { PlanUsageState } from './plan-usage-store';

interface PlanUsagePopoverProps {
  state: PlanUsageState;
  onClose: () => void;
}

function Content({ state }: { state: PlanUsageState }) {
  if (state.kind === 'loading') return <ProgressIndicator />;
  if (state.kind === 'unavailable') return <p className="plan-usage-message">Plan usage is not available</p>;
  return (
    <ul className="plan-limits">
      {state.limits.map((limit) => (
        <PlanLimitRow key={limit.label} limit={limit} nowMs={state.readAt} />
      ))}
    </ul>
  );
}

export function PlanUsagePopover({ state, onClose }: PlanUsagePopoverProps) {
  const leaving = useLeaving();
  const phone = usePhoneLayout();
  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (leaving || event.key !== 'Escape') return;
    event.preventDefault();
    onClose();
  };
  if (phone) {
    return (
      <Dialog title="Plan Usage" onCancel={onClose}>
        <Content state={state} />
      </Dialog>
    );
  }
  return (
    <section
      className={leaving ? 'plan-usage-popover vx-surface-1 vx-popup-glass is-leaving' : 'plan-usage-popover vx-surface-1 vx-popup-glass'}
      role="dialog"
      aria-label="Plan Usage"
      aria-hidden={leaving || undefined}
      onKeyDown={handleKeyDown}
    >
      <header className="dialog-header">
        <h2 className="dialog-title">Plan Usage</h2>
        <button type="button" className="icon-button plan-usage-close" aria-label="Close" onClick={leaving ? undefined : onClose}>
          <XIcon />
        </button>
      </header>
      <div className="plan-usage-body">
        <Content state={state} />
      </div>
    </section>
  );
}
