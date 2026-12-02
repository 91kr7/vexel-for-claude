import { useEffect, useState, type MouseEvent } from 'react';
import { closeWindow, minimizeWindow, toggleMaximizeWindow, useWindowMaximized } from './desktop-bridge';
import {
  CaptionCloseGlyph,
  CaptionMaximizeGlyph,
  CaptionMinimizeGlyph,
  CaptionRestoreGlyph,
  DotCloseGlyph,
  DotMaximizeGlyph,
  DotMinimizeGlyph,
  DotRestoreGlyph,
} from './icons/Icons';
import type { Look } from './theme/look-store';

// A click must not take the focus, so an open dialog keeps it.
function keepFocus(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault();
}

function useWindowFocused(): boolean {
  const [focused, setFocused] = useState(() => typeof document === 'undefined' || document.hasFocus());
  useEffect(() => {
    const onFocus = () => setFocused(true);
    const onBlur = () => setFocused(false);
    window.addEventListener('focus', onFocus);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('blur', onBlur);
    };
  }, []);
  return focused;
}

export function WindowButtons({ look = 'vexel' }: { look?: Look }) {
  const maximized = useWindowMaximized();
  const focused = useWindowFocused();
  const maximizeLabel = maximized ? 'Restore' : 'Maximize';

  if (look === 'windows11') {
    return (
      <div className="caption-buttons">
        <button type="button" className="caption-button" aria-label="Minimize" onMouseDown={keepFocus} onClick={minimizeWindow}>
          <CaptionMinimizeGlyph />
        </button>
        <button type="button" className="caption-button" aria-label={maximizeLabel} onMouseDown={keepFocus} onClick={toggleMaximizeWindow}>
          {maximized ? <CaptionRestoreGlyph /> : <CaptionMaximizeGlyph />}
        </button>
        <button type="button" className="caption-button caption-close" aria-label="Close" onMouseDown={keepFocus} onClick={closeWindow}>
          <CaptionCloseGlyph />
        </button>
      </div>
    );
  }

  return (
    <div className={focused ? 'window-buttons' : 'window-buttons inactive'}>
      <button type="button" className="window-button window-close" aria-label="Close" onMouseDown={keepFocus} onClick={closeWindow}>
        <DotCloseGlyph />
      </button>
      <button type="button" className="window-button window-minimize" aria-label="Minimize" onMouseDown={keepFocus} onClick={minimizeWindow}>
        <DotMinimizeGlyph />
      </button>
      <button type="button" className="window-button window-maximize" aria-label={maximizeLabel} onMouseDown={keepFocus} onClick={toggleMaximizeWindow}>
        {maximized ? <DotRestoreGlyph /> : <DotMaximizeGlyph />}
      </button>
    </div>
  );
}
