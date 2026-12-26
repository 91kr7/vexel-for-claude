// Contrast of a text as a ratio (WCAG 2.2 AA asks for 4.5:1), for the specs that check that a text is readable.
import type { Locator } from '@playwright/test';

export const READABLE = 4.5;

/** The contrast of a text colour on what is painted under the element. */
export const contrastOf = (target: Locator, pseudo?: string) =>
  target.evaluate((el, name) => {
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const layers = [getComputedStyle(el, name).color];
    for (let node: Element | null = el; node; node = node.parentElement) {
      // The glass of a window is painted by a layer behind its content.
      if (node.matches('.vx-popup-glass')) layers.push(getComputedStyle(node, '::before').backgroundColor);
      layers.push(getComputedStyle(node).backgroundColor);
    }
    const luminanceOf = (colours: string[]) => {
      for (const colour of [...colours].reverse()) {
        context.fillStyle = colour;
        context.fillRect(0, 0, 1, 1);
      }
      const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((part) => (part / 255 <= 0.04045 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const [low, high] = [luminanceOf(layers), luminanceOf(layers.slice(1))].sort((a, b) => a - b);
    return (high! + 0.05) / (low! + 0.05);
  }, pseudo);
