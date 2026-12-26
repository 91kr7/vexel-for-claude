import { useLayoutEffect } from 'react';
import { pageLookStore } from './look-store';
import { pageThemeStore } from './theme-store';

export type TopOfScreen = 'list' | 'session';

const TOP_ELEMENT: Record<TopOfScreen, string> = {
  list: '.top-bar',
  session: '.main-view:not(.is-leaving) .session-header',
};

type Channels = [red: number, green: number, blue: number];

/** The two forms of a computed colour; `color(srgb …)`, given for a `color-mix()`, has channels from 0 to 1. */
function readColor(text: string): { channels: Channels; alpha: number } | undefined {
  const [, form, values = ''] = /^(rgba?\(|color\(srgb )([^)]+)\)$/.exec(text) ?? [];
  const [red, green, blue, alpha = 1] = values.split(/[\s,/]+/).map(Number);
  if (red === undefined || green === undefined || blue === undefined || [red, green, blue, alpha].some(Number.isNaN)) return undefined;
  const scale = form === 'color(srgb ' ? 255 : 1;
  return { channels: [red * scale, green * scale, blue * scale], alpha };
}

/** The background colour seen at `element`, mixed with the ones behind it. `undefined` when one cannot be read or none is opaque. */
function seenColor(element: Element | null): Channels | undefined {
  if (!element) return undefined;
  const color = readColor(getComputedStyle(element).backgroundColor);
  if (!color) return undefined;
  const { channels, alpha } = color;
  if (alpha >= 1) return channels;
  const behind = seenColor(element.parentElement);
  if (!behind) return undefined;
  const mix = (front: number, back: number) => front * alpha + back * (1 - alpha);
  return [mix(channels[0], behind[0]), mix(channels[1], behind[1]), mix(channels[2], behind[2])];
}

function declareColor(view: TopOfScreen): void {
  const color = seenColor(document.querySelector(TOP_ELEMENT[view]));
  if (color) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', `rgb(${color.map(Math.round).join(', ')})`);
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
