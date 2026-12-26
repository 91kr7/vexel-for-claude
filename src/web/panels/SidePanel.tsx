import { type KeyboardEvent, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { keepFocusInside } from '../dialogs/Dialog';
import { XIcon } from '../icons/Icons';
import { useLeaving } from '../motion/ExitPresence';
import { usePhoneLayout } from '../phone-layout';

interface SidePanelProps {
  name: string;
  className: string;
  header: ReactNode;
  onClose?: () => void;
  children: ReactNode;
}

/** A panel beside the terminal, or a sheet in the phone layout: one element, so a turned phone keeps the content. */
export function SidePanel({ name, className, header, onClose, children }: SidePanelProps) {
  const phone = usePhoneLayout();
  const leaving = useLeaving();
  const frameRef = useRef<HTMLElement>(null);
  const [opener] = useState(() => (typeof document === 'undefined' ? null : document.activeElement));
  const modal = phone && !leaving;

  useEffect(() => {
    const frame = frameRef.current;
    if (modal && frame && !frame.contains(document.activeElement)) frame.focus();
  }, [modal]);

  // The cleanup alone serves the panel that goes at once: while the panel stays, React undoes a focus move of a cleanup.
  useLayoutEffect(() => {
    const frame = frameRef.current;
    const giveFocusBack = () => {
      const focused = document.activeElement;
      if (!frame?.contains(focused)) return;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
      else if (focused instanceof HTMLElement) focused.blur();
    };
    if (!leaving) return giveFocusBack;
    giveFocusBack();
  }, [leaving, opener]);

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Tab') keepFocusInside(event);
    else if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose?.();
    }
  };

  return (
    <>
      {phone && (
        <div
          className={leaving ? 'side-panel-backdrop is-leaving' : 'side-panel-backdrop'}
          onMouseDown={(event) => event.preventDefault()}
          onClick={leaving ? undefined : onClose}
        />
      )}
      <section
        ref={frameRef}
        className={['side-panel', phone ? 'vx-popup-glass' : '', className, leaving ? 'is-leaving' : ''].filter(Boolean).join(' ')}
        role={phone ? 'dialog' : undefined}
        aria-modal={modal || undefined}
        aria-label={name}
        aria-hidden={leaving || undefined}
        tabIndex={phone ? -1 : undefined}
        onKeyDown={modal ? onKeyDown : undefined}
      >
        <span className="dialog-handle" aria-hidden="true" />
        <header className="side-panel-header">
          {header}
          {onClose && (
            <button type="button" className="icon-button side-panel-close" aria-label={`Close ${name}`} onClick={onClose}>
              <XIcon />
            </button>
          )}
        </header>
        {children}
      </section>
    </>
  );
}
