import { useLayoutEffect } from 'react';

const VISIBLE_HEIGHT = '--visible-height';
const KEYBOARD_MARK = 'data-keyboard';
const KEYBOARD_MIN_HEIGHT = 120;
const SAFE_AREA_VIEWPORT = ', viewport-fit=cover';

function showFocusedField(): void {
  const field = document.activeElement;
  // xterm.js keeps its own hidden field at the cursor.
  if (field instanceof HTMLInputElement) field.scrollIntoView({ block: 'nearest' });
}

export function useVisibleHeight(active: boolean): void {
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;
    const root = document.documentElement;
    let shown: number | undefined;
    const follow = () => {
      // `height` is in zoomed pixels: a zoom by hand does not change the page height.
      const height = Math.round(viewport.height * viewport.scale);
      if (height !== shown) {
        shown = height;
        root.style.setProperty(VISIBLE_HEIGHT, `${height}px`);
        root.toggleAttribute(KEYBOARD_MARK, root.clientHeight - height > KEYBOARD_MIN_HEIGHT);
        showFocusedField();
      }
      // iOS scrolls the page up when the keyboard opens.
      if (viewport.scale <= 1.01 && (window.scrollY !== 0 || viewport.offsetTop !== 0)) window.scrollTo(0, 0);
    };
    follow();
    viewport.addEventListener('resize', follow);
    viewport.addEventListener('scroll', follow);
    return () => {
      viewport.removeEventListener('resize', follow);
      viewport.removeEventListener('scroll', follow);
      root.style.removeProperty(VISIBLE_HEIGHT);
      root.removeAttribute(KEYBOARD_MARK);
    };
  }, [active]);

  useLayoutEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (!active || !meta) return;
    const content = meta.content;
    meta.content = content + SAFE_AREA_VIEWPORT;
    return () => {
      meta.content = content;
    };
  }, [active]);
}
