// Tests of plan-windows_native, batch windows-tray: the ICO files of the tray on Windows (AttentionIcon and AppIcon specs, REQ-37, REQ-40).
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

const SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];
const TRAY_SIZES = [16, 20, 24];
const NORMAL = 'vexel-for-claude';
const ATTENTION = 'vexel-for-claude-attention';

interface Image {
  width: number;
  height: number;
  /** RGBA, 4 bytes per pixel, row after row. */
  pixels: Buffer;
}

const file = (name: string) => readFileSync(new URL(`./icons/${name}`, import.meta.url));

/** Decodes an 8-bit RGBA, non-interlaced PNG. */
function decodePng(png: Buffer): Image {
  expect(png.subarray(1, 4).toString('latin1')).toBe('PNG');
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  expect({ bitDepth: png[24], colourType: png[25], interlace: png[28] }).toEqual({ bitDepth: 8, colourType: 6, interlace: 0 });
  const chunks: Buffer[] = [];
  for (let at = 8; at < png.length; ) {
    const length = png.readUInt32BE(at);
    if (png.subarray(at + 4, at + 8).toString('latin1') === 'IDAT') chunks.push(png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * 4;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]!;
    for (let x = 0; x < stride; x++) {
      const value = raw[y * (stride + 1) + 1 + x]!;
      const a = x >= 4 ? pixels[y * stride + x - 4]! : 0;
      const b = y > 0 ? pixels[(y - 1) * stride + x]! : 0;
      const c = x >= 4 && y > 0 ? pixels[(y - 1) * stride + x - 4]! : 0;
      const p = a + b - c;
      const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      const predictor = [0, a, b, (a + b) >> 1, paeth][filter]!;
      pixels[y * stride + x] = (value + predictor) & 0xff;
    }
  }
  return { width, height, pixels };
}

/** The images of an ICO, by size. Each entry is a PNG or a 32-bit bitmap. */
function icoImages(name: string): Map<number, Image> {
  const ico = file(name);
  expect([ico.readUInt16LE(0), ico.readUInt16LE(2)]).toEqual([0, 1]);
  const images = new Map<number, Image>();
  for (let i = 0; i < ico.readUInt16LE(4); i++) {
    const at = 6 + i * 16;
    const width = ico[at] || 256;
    const height = ico[at + 1] || 256;
    expect(height, `${name} ${width} px is square`).toBe(width);
    const data = ico.subarray(ico.readUInt32LE(at + 12), ico.readUInt32LE(at + 12) + ico.readUInt32LE(at + 8));
    images.set(width, data.subarray(1, 4).toString('latin1') === 'PNG' ? decodePng(data) : decodeBitmap(data, width));
  }
  return images;
}

/** Decodes a 32-bit BMP entry of an ICO (bottom-up, BGRA). */
function decodeBitmap(data: Buffer, width: number): Image {
  expect(data.readUInt16LE(14)).toBe(32);
  const header = data.readUInt32LE(0);
  const pixels = Buffer.alloc(width * width * 4);
  for (let y = 0; y < width; y++)
    for (let x = 0; x < width; x++) {
      const from = header + ((width - 1 - y) * width + x) * 4;
      const to = (y * width + x) * 4;
      pixels.set([data[from + 2]!, data[from + 1]!, data[from]!, data[from + 3]!], to);
    }
  return { width, height: width, pixels };
}

/** Box-filter downscale of a square image, with alpha-weighted colours. */
function downscale(image: Image, size: number): Image {
  const pixels = Buffer.alloc(size * size * 4);
  const step = image.width / size;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0, 0];
      let count = 0;
      for (let sy = Math.floor(y * step); sy < Math.floor((y + 1) * step); sy++)
        for (let sx = Math.floor(x * step); sx < Math.floor((x + 1) * step); sx++) {
          const at = (sy * image.width + sx) * 4;
          const alpha = image.pixels[at + 3]!;
          for (let k = 0; k < 3; k++) sum[k]! += image.pixels[at + k]! * alpha;
          sum[3]! += alpha;
          count++;
        }
      const at = (y * size + x) * 4;
      for (let k = 0; k < 3; k++) pixels[at + k] = sum[3]! === 0 ? 0 : Math.round(sum[k]! / sum[3]!);
      pixels[at + 3] = Math.round(sum[3]! / count);
    }
  return { width: size, height: size, pixels };
}

/** Mean difference per channel, colours weighted by the alpha of both pixels. */
function meanDifference(a: Image, b: Image): number {
  let total = 0;
  for (let at = 0; at < a.pixels.length; at += 4) {
    const weight = Math.min(a.pixels[at + 3]!, b.pixels[at + 3]!) / 255;
    for (let k = 0; k < 3; k++) total += Math.abs(a.pixels[at + k]! - b.pixels[at + k]!) * weight;
    total += Math.abs(a.pixels[at + 3]! - b.pixels[at + 3]!);
  }
  return total / a.pixels.length;
}

type Rgb = [number, number, number];

/** Opaque pixels in the given region, as RGB. */
function opaquePixels(image: Image, region: (x: number, y: number) => boolean = () => true): Rgb[] {
  const found: Rgb[] = [];
  for (let y = 0; y < image.height; y++)
    for (let x = 0; x < image.width; x++) {
      const at = (y * image.width + x) * 4;
      if (region(x, y) && image.pixels[at + 3]! >= 200) found.push([image.pixels[at]!, image.pixels[at + 1]!, image.pixels[at + 2]!]);
    }
  return found;
}

const distance = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** WCAG relative luminance and contrast ratio. */
function luminance([r, g, b]: Rgb): number {
  const linear = (channel: number) => (channel / 255 <= 0.04045 ? channel / 255 / 12.92 : ((channel / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}
const contrast = (a: Rgb, b: Rgb) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
};

const AMBER: Rgb = [0xf5, 0x9e, 0x0b];
const DARK: Rgb = [0x0b, 0x0b, 0x0e];
const LIGHT: Rgb = [0xff, 0xff, 0xff];

describe.each([
  ['AttentionIcon', ATTENTION],
  ['AppIcon', NORMAL],
])('%s ICO for the Windows tray', (_component, name) => {
  const images = icoImages(`${name}.ico`);
  const png = decodePng(file(`${name}.png`));

  it('holds the sizes 16, 20, 24, 32, 40, 48, 64, 128 and 256 px', () => {
    expect([...images.keys()].sort((a, b) => a - b)).toEqual(SIZES);
  });

  it('is 32-bit with transparency at every size', () => {
    for (const [size, image] of images) {
      const alphas = new Set<number>();
      for (let at = 3; at < image.pixels.length; at += 4) alphas.add(image.pixels[at]!);
      expect(alphas.has(255) && [...alphas].some((alpha) => alpha < 255), `${size} px has opaque and transparent pixels`).toBe(true);
    }
  });

  it('each size is the PNG scaled down', () => {
    for (const [size, image] of images) expect(meanDifference(image, downscale(png, size)), `${size} px`).toBeLessThan(12);
  });

  // plan-windows_native/REQ-40: a part with the 3:1 non-text contrast of WCAG against a white and against a black taskbar
  it.each(TRAY_SIZES)('stands out on a light and on a dark taskbar at %i px', (size) => {
    const pixels = opaquePixels(images.get(size)!);
    expect(Math.max(...pixels.map((pixel) => contrast(pixel, LIGHT))), 'on a light taskbar').toBeGreaterThanOrEqual(3);
    expect(Math.max(...pixels.map((pixel) => contrast(pixel, [0, 0, 0]))), 'on a dark taskbar').toBeGreaterThanOrEqual(3);
  });
});

describe('AttentionIcon ICO badge', () => {
  const attention = icoImages(`${ATTENTION}.ico`);
  const normal = icoImages(`${NORMAL}.ico`);

  // plan-windows_native/REQ-37: the attention look is not the normal look, at every size
  it('differs from the AppIcon ICO at every size', () => {
    for (const size of SIZES) expect(attention.get(size)!.pixels.equals(normal.get(size)!.pixels), `${size} px`).toBe(false);
  });

  // plan-windows_native/REQ-40, AttentionIcon: the amber core and its dark and light rings stay visible at 16 to 24 px
  it.each(TRAY_SIZES)('shows an amber core with a dark and a light ring in the top right corner at %i px', (size) => {
    const corner = opaquePixels(attention.get(size)!, (x, y) => x >= size / 2 && y < size / 2);
    expect(corner.some((pixel) => distance(pixel, AMBER) < 70), 'amber core').toBe(true);
    expect(corner.some((pixel) => distance(pixel, DARK) < 60), 'dark ring').toBe(true);
    expect(corner.some((pixel) => distance(pixel, LIGHT) < 60), 'light ring').toBe(true);
  });
});
