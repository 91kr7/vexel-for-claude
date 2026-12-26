import { useLayoutEffect } from 'react';
import { pageLookStore } from './look-store';
import { pageThemeStore } from './theme-store';

export type TopOfScreen = 'list' | 'session';

const TOP_ELEMENT: Record<TopOfScreen, string> = {
  list: '.top-bar',
  session: '.main-view:not(.is-leaving) .session-header',
};

type Channels = [red: number, green: number, blue: number];

/** The background colour seen at `element`, mixed with the ones behind it. `undefined` when none of them is opaque. */
function seenColor(element: Element | null): Channels | undefined {
  if (!element) return undefined;
  const [red, green, blue, alpha = 1] = (getComputedStyle(element).backgroundColor.match(/[\d.]+/g) ?? []).map(Number);
  if (red === undefined || green === undefined || blue === undefined) return seenColor(element.parentElement);
  if (alpha >= 1) return [red, green, blue];
  const behind = seenColor(element.parentElement);
  if (!behind) return undefined;
  const mix = (front: number, back: number) => Math.round(front * alpha + back * (1 - alpha));
  return [mix(red, behind[0]), mix(green, behind[1]), mix(blue, behind[2])];
}

function declareColor(view: TopOfScreen): void {
  const color = seenColor(document.querySelector(TOP_ELEMENT[view]));
  if (color) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', `rgb(${color.join(', ')})`);
}

/** Gives the status bar of Android the colour of the top of the screen. */
export function useStatusBarColor(view: TopOfScreen): void {
  useLayoutEffect(() => {
    const declare = () => declareColor(view);
    declare();
    // The stores call their listeners once the page has its new colours.
    const stopTheme = pageThemeStore().subscribe(declare);
    const stopLook = pageLookStore().subscribe(declare);
    return () => {
      stopTheme();
      stopLook();
    };
  }, [view]);
}
