import type { Terminal } from '@xterm/xterm';
import { isPhoneLayout } from '../phone-layout';

const SWIPE_START_PX = 8;

function scrollRows(terminal: Terminal, rows: number, touch: Touch): void {
  if (terminal.buffer.active.type === 'normal' && terminal.modes.mouseTrackingMode === 'none') {
    terminal.scrollLines(rows);
    return;
  }
  // Claude Code scrolls its own text here: it gets the swipe as wheel steps, one per row.
  const screen = terminal.element?.querySelector('.xterm-screen');
  const { clientX, clientY } = touch;
  for (let step = 0; step < Math.abs(rows); step++) {
    screen?.dispatchEvent(
      new WheelEvent('wheel', { deltaY: Math.sign(rows), deltaMode: WheelEvent.DOM_DELTA_LINE, clientX, clientY, bubbles: true, cancelable: true }),
    );
  }
}

/** xterm.js has no touch scroll: a vertical swipe of one finger scrolls the terminal text in the phone layout. */
export function scrollOnSwipe(terminal: Terminal, container: HTMLElement, signal: AbortSignal): void {
  let endSwipe: (() => void) | undefined;
  signal.addEventListener('abort', () => endSwipe?.());
  container.addEventListener(
    'touchstart',
    (start) => {
      endSwipe?.();
      const first = start.touches[0];
      const { target } = start;
      if (!first || !target || start.touches.length > 1 || !isPhoneLayout()) return;
      let lastY = first.clientY;
      let swiping = false;
      const move = (event: Event) => {
        const { touches } = event as TouchEvent;
        const touch = touches[0];
        const rowHeight = (container.querySelector('.xterm-screen')?.clientHeight ?? 0) / terminal.rows;
        if (!touch || touches.length > 1 || rowHeight <= 0) return;
        swiping ||= Math.abs(touch.clientY - lastY) >= SWIPE_START_PX;
        if (!swiping) return;
        if (event.cancelable) event.preventDefault();
        const rows = Math.trunc((lastY - touch.clientY) / rowHeight);
        if (rows === 0) return;
        lastY -= rows * rowHeight;
        scrollRows(terminal, rows, touch);
      };
      // On the target itself: a redraw removes the touched row from the page, and its events no longer bubble.
      target.addEventListener('touchmove', move, { passive: false });
      endSwipe = () => target.removeEventListener('touchmove', move);
    },
    { passive: true, signal },
  );
}
