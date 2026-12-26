import { createContext, type KeyboardEvent, type ReactNode, type RefObject, useContext, useEffect, useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { Dialog } from '../dialogs/Dialog';
import { Spinner } from '../feedback/ProgressIndicator';
import { usePhoneLayout } from '../phone-layout';

const WINDOW_MARGIN = 12;
const BUTTON_GAP = 6;

const ChooseContext = createContext<(action: () => void) => void>((action) => action());

function placeNear(button: HTMLElement, frame: HTMLElement): void {
  const { bottom, right } = button.getBoundingClientRect();
  const { clientWidth, clientHeight } = document.documentElement;
  const left = Math.min(clientWidth - frame.offsetWidth - WINDOW_MARGIN, right - frame.offsetWidth);
  const top = Math.min(clientHeight - frame.offsetHeight - WINDOW_MARGIN, bottom + BUTTON_GAP);
  frame.style.left = `${Math.max(WINDOW_MARGIN, left)}px`;
  frame.style.top = `${Math.max(WINDOW_MARGIN, top)}px`;
}

interface ActionMenuProps {
  title: string;
  /** The button that opens the menu: the menu sits near it and gives it the focus back. */
  buttonRef: RefObject<HTMLElement>;
  onClose: () => void;
  children: ReactNode;
}

export function ActionMenu({ title, buttonRef, onClose, children }: ActionMenuProps) {
  const phone = usePhoneLayout();
  const itemsRef = useRef<HTMLDivElement>(null);
  const enabledButtons = () => [...(itemsRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? [])];

  useLayoutEffect(() => {
    const frame = itemsRef.current?.closest<HTMLElement>('.action-menu');
    if (phone || !frame) return;
    const place = () => buttonRef.current && placeNear(buttonRef.current, frame);
    place();
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('resize', place);
      frame.style.left = frame.style.top = '';
    };
  }, [phone, buttonRef]);

  useEffect(() => enabledButtons()[0]?.focus({ preventScroll: true }), []);

  // Dialog alone is not enough: iOS focuses no button on a tap, so it has no button to go back to.
  const close = () => {
    onClose();
    buttonRef.current?.focus();
  };

  // The menu gives the focus back before the action, so it never takes it from what the action opens.
  const choose = (action: () => void) => {
    flushSync(close);
    action();
  };

  const moveFocus = (event: KeyboardEvent) => {
    const buttons = enabledButtons();
    const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
    const target = {
      ArrowDown: (current + 1) % buttons.length,
      ArrowUp: (Math.max(current, 0) - 1 + buttons.length) % buttons.length,
      Home: 0,
      End: buttons.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    buttons[target]?.focus();
  };

  return (
    <Dialog title={title} className="action-menu" onCancel={close} closeOnBackdrop>
      <div className="action-menu-items" ref={itemsRef} onKeyDown={moveFocus}>
        <ChooseContext.Provider value={choose}>{children}</ChooseContext.Provider>
      </div>
    </Dialog>
  );
}

interface MenuItemProps {
  icon?: ReactNode;
  danger?: boolean;
  busy?: boolean;
  disabled?: boolean;
  /** Closes the menu, then runs. */
  onChoose: () => void;
  children: ReactNode;
}

export function MenuItem({ icon, danger = false, busy = false, disabled = false, onChoose, children }: MenuItemProps) {
  const choose = useContext(ChooseContext);
  return (
    <button
      type="button"
      className={danger ? 'menu-item menu-item-danger' : 'menu-item'}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      onClick={() => choose(onChoose)}
    >
      {busy ? <Spinner /> : icon}
      {children}
    </button>
  );
}

export function MenuRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="menu-item">
      <span className="menu-row-label">{label}</span>
      {children}
    </div>
  );
}
