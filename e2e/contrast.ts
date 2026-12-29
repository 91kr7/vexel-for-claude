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

/** The lowest contrast of a text on the pixels that the page really paints behind it, blurred terminal text included. */
export async function paintedContrastOf(target: Locator): Promise<number> {
  const colour = await target.evaluate((el) => getComputedStyle(el).color);
  const hideText = (hidden: boolean) =>
    target.evaluate((el, value) => {
      for (const node of [el, ...el.querySelectorAll<HTMLElement>('*')]) (node as HTMLElement).style.color = value;
    }, hidden ? 'transparent' : '');
  await hideText(true);
  const picture = (await target.screenshot()).toString('base64');
  await hideText(false);
  return target.evaluate(async (_el, [png, text]) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    const luminancesOf = (width: number, height: number) => {
      const { data } = context.getImageData(0, 0, width, height);
      return Array.from({ length: width * height }, (_, n) => {
        const [r, g, b] = [...data.subarray(n * 4, n * 4 + 3)].map((part) => (part / 255 <= 0.04045 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      });
    };
    context.fillStyle = text!;
    context.fillRect(0, 0, 1, 1);
    const [own] = luminancesOf(1, 1);
    context.drawImage(image, 0, 0);
    return luminancesOf(image.width, image.height).reduce((lowest, painted) => Math.min(lowest, (Math.max(own!, painted) + 0.05) / (Math.min(own!, painted) + 0.05)), Infinity);
  }, [picture, colour] as const);
}
