// Tests of plan-macos_support, batch menu-bar-dock: MenuBarIcon spec.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

interface Image {
  width: number;
  height: number;
  /** RGBA, 4 bytes per pixel, row by row. */
  pixels: Uint8Array;
}

const icon = (file: string) => readFileSync(new URL(`./icons/${file}`, import.meta.url));

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const GREY_ALPHA = 4;
const RGBA = 6;

function paeth(left: number, up: number, upLeft: number): number {
  const p = left + up - upLeft;
  const pa = Math.abs(p - left);
  const pb = Math.abs(p - up);
  const pc = Math.abs(p - upLeft);
  if (pa <= pb && pa <= pc) return left;
  return pb <= pc ? up : upLeft;
}

// Minimal decoder: 8-bit, non-interlaced PNG with an alpha channel.
function decodePng(png: Buffer): Image {
  expect(png.subarray(0, 8)).toEqual(PNG_SIGNATURE);
  let offset = 8;
  let width = 0;
  let height = 0;
  let colourType = -1;
  const data: Buffer[] = [];
  while (offset < png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.subarray(offset + 4, offset + 8).toString('latin1');
    const body = png.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      expect({ bitDepth: body[8], interlace: body[12] }).toEqual({ bitDepth: 8, interlace: 0 });
      colourType = body[9] ?? -1;
    } else if (type === 'IDAT') {
      data.push(body);
    }
    offset += 12 + length;
  }
  // A template image draws its shape with transparency, so the PNG must have an alpha channel.
  expect([GREY_ALPHA, RGBA]).toContain(colourType);
  const channels = colourType === RGBA ? 4 : 2;
  const stride = width * channels;
  const raw = inflateSync(Buffer.concat(data));
  const rows = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const value = raw[y * (stride + 1) + 1 + x] ?? 0;
      const left = x >= channels ? (rows[y * stride + x - channels] ?? 0) : 0;
      const up = y > 0 ? (rows[(y - 1) * stride + x] ?? 0) : 0;
      const upLeft = x >= channels && y > 0 ? (rows[(y - 1) * stride + x - channels] ?? 0) : 0;
      const predictor = [0, left, up, (left + up) >> 1, paeth(left, up, upLeft)][filter ?? 0] ?? 0;
      rows[y * stride + x] = (value + predictor) & 0xff;
    }
  }
  const pixels = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    if (channels === 4) {
      pixels.set(rows.subarray(i * 4, i * 4 + 4), i * 4);
    } else {
      const grey = rows[i * 2] ?? 0;
      pixels.set([grey, grey, grey, rows[i * 2 + 1] ?? 0], i * 4);
    }
  }
  return { width, height, pixels };
}

const NEARLY_TRANSPARENT = 16;

const alphaAt = (image: Image, x: number, y: number) => image.pixels[(y * image.width + x) * 4 + 3] ?? 0;

const LOOKS = [
  { normal: 'vexel-for-claude-menu-barTemplate.png', attention: 'vexel-for-claude-menu-bar-attentionTemplate.png', size: 18 },
  { normal: 'vexel-for-claude-menu-barTemplate@2x.png', attention: 'vexel-for-claude-menu-bar-attentionTemplate@2x.png', size: 36 },
] as const;
const PNG_FILES = LOOKS.flatMap((look) => [
  [look.normal, look.size],
  [look.attention, look.size],
] as const);

describe('MenuBarIcon files', () => {
  // plan-macos_support/REQ-35: template images at 1x (18 px) and 2x (36 px)
  it.each(PNG_FILES)('%s is a %i px square PNG', (file, size) => {
    const image = decodePng(icon(file));
    expect([image.width, image.height]).toEqual([size, size]);
  });

  // plan-macos_support/REQ-35: each look has its SVG source
  it.each(['vexel-for-claude-menu-bar.svg', 'vexel-for-claude-menu-bar-attention.svg'])('%s is an SVG', (file) => {
    expect(icon(file).toString('utf8')).toMatch(/<svg[\s>]/);
  });
});

describe('MenuBarIcon as a template image', () => {
  // plan-macos_support/REQ-38: every visible pixel is black, only the transparency draws the shape
  it.each(PNG_FILES)('%s draws with black pixels and transparency only', (file) => {
    const { pixels } = decodePng(icon(file));
    const coloured: number[] = [];
    let visible = 0;
    let transparent = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] === 0) {
        transparent++;
        continue;
      }
      visible++;
      if (pixels[i] !== 0 || pixels[i + 1] !== 0 || pixels[i + 2] !== 0) coloured.push(i / 4);
    }
    expect(coloured, 'pixels that are visible and not black').toEqual([]);
    expect(visible).toBeGreaterThan(0);
    expect(transparent).toBeGreaterThan(0);
  });

  // MenuBarIcon: the normal look has the letters "VX" cut out of the filled square
  it.each(LOOKS)('$normal has transparent pixels cut out of the middle of the square', ({ normal }) => {
    const image = decodePng(icon(normal));
    const middle: number[] = [];
    for (let y = Math.floor(image.height / 3); y < Math.ceil((image.height * 2) / 3); y++)
      for (let x = Math.floor(image.width / 3); x < Math.ceil((image.width * 2) / 3); x++) middle.push(alphaAt(image, x, y));
    expect(middle.some((alpha) => alpha === 0)).toBe(true);
    expect(middle.some((alpha) => alpha === 255)).toBe(true);
  });

  // plan-macos_support/REQ-35, REQ-38: the looks differ only by the badge and its gap, on the top right corner
  it.each(LOOKS)('$attention differs from $normal only on the top right corner', ({ normal, attention }) => {
    const plain = decodePng(icon(normal));
    const badged = decodePng(icon(attention));
    const outside: string[] = [];
    let insideDiffers = 0;
    for (let y = 0; y < plain.height; y++)
      for (let x = 0; x < plain.width; x++) {
        const differs = alphaAt(plain, x, y) !== alphaAt(badged, x, y);
        const topRight = x >= plain.width / 2 && y < plain.height / 2;
        if (differs && !topRight) outside.push(`${x},${y}`);
        if (differs && topRight) insideDiffers++;
      }
    expect(outside, 'pixels that differ outside the top right corner').toEqual([]);
    expect(insideDiffers).toBeGreaterThan(0);
  });

  // plan-macos_support/REQ-38: the badge is set apart by a transparent gap, not by a colour.
  // At 18 px the gap is under one pixel wide, so anti-aliasing leaves a faint alpha in it.
  it.each(LOOKS)('$attention has a transparent gap where $normal is filled', ({ normal, attention }) => {
    const plain = decodePng(icon(normal));
    const badged = decodePng(icon(attention));
    let gap = 0;
    for (let y = 0; y < plain.height / 2; y++)
      for (let x = Math.ceil(plain.width / 2); x < plain.width; x++)
        if (alphaAt(plain, x, y) === 255 && alphaAt(badged, x, y) < NEARLY_TRANSPARENT) gap++;
    expect(gap).toBeGreaterThan(0);
  });
});
