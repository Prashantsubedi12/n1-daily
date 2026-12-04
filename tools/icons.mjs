#!/usr/bin/env node
// Draws the app icons from one set of shapes so every size matches.
// Each PNG is drawn at its final pixel size with edges snapped to whole pixels, so it stays sharp
// instead of being a blurry downscale of the 512 version.
//
//   CHROME_PATH=/path/to/chrome node tools/icons.mjs
//
// Writes icons/icon.svg and the PNGs listed in SIZES. Re-run it after changing the shapes below.
import { writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const BLUE = '#244ca6';
const WHITE = '#ffffff';
const RED = '#e8553e';
const CORNER = 112 / 512; // corner radius of the rounded tile, as a share of the side

// "N1" and the red underline, in 512-unit space, top-left of the group at 0,0.
// Stems are all 46 wide; the N's diagonal is cut so it looks as heavy as the stems.
const STEM = 46;
const N = [[0, 200], [0, 0], [52, 0], [124, 120], [124, 0], [170, 0], [170, 200], [118, 200], [46, 80], [46, 200]];
const ONE_X = 244; // left edge of the 1's stem
const ONE = [[ONE_X, 0], [ONE_X + STEM, 0], [ONE_X + STEM, 200], [ONE_X, 200], [ONE_X, 44], [ONE_X - 40, 80], [ONE_X - 40, 36]];
const GROUP_W = ONE_X + STEM; // 290
const LINE = { w: 150, h: 24, gap: 30 };

// tile: 'rounded' keeps transparent corners (browser tabs, desktop installs);
//       'full' fills the square so iOS and Android can cut their own shape.
// scale: size of the artwork relative to the 512 design; maskable icons keep it inside the 80% safe circle.
// track: extra space between N and 1 (design units), so they don't run together when tiny.
// lineMin: thinnest the underline may get, in output pixels, so it doesn't vanish when small.
const SIZES = [
  { file: 'icon-32.png', size: 32, tile: 'rounded', scale: 1.1, lineMin: 3, track: 24 },
  { file: 'icon-180.png', size: 180, tile: 'full', scale: 1 },
  { file: 'icon-192.png', size: 192, tile: 'rounded', scale: 1 },
  { file: 'icon-512.png', size: 512, tile: 'rounded', scale: 1 },
  { file: 'icon-maskable-192.png', size: 192, tile: 'full', scale: 0.82 },
  { file: 'icon-maskable-512.png', size: 512, tile: 'full', scale: 0.82 },
];

function draw({ size, tile, scale = 1, lineMin = 0, track = 0, snap = true }) {
  const s = size / 512;
  const k = scale;
  const lineH = Math.max(LINE.h * k * s, lineMin) / s / k; // in design units
  const groupH = 200 + LINE.gap + lineH;
  const groupW = GROUP_W + track;
  const ox = 256 - (groupW * k) / 2;
  const oy = 256 - (groupH * k) / 2;
  const r = v => (snap ? Math.round(v) : Math.round(v * 100) / 100);
  const X = x => r((ox + x * k) * s);
  const Y = y => r((oy + y * k) * s);
  const poly = (pts, dx = 0) => 'M' + pts.map(([x, y]) => `${X(x + dx)} ${Y(y)}`).join('L') + 'Z';

  const lx = X((groupW - LINE.w) / 2);
  const ly = Y(200 + LINE.gap);
  const lw = X((groupW + LINE.w) / 2) - lx;
  const lh = Math.max(Y(200 + LINE.gap + lineH) - ly, 1);
  const bg = tile === 'full'
    ? `<rect width="${size}" height="${size}" fill="${BLUE}"/>`
    : `<rect width="${size}" height="${size}" rx="${r(size * CORNER)}" fill="${BLUE}"/>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  ${bg}
  <path fill="${WHITE}" d="${poly(N)}${poly(ONE, track)}"/>
  <rect x="${lx}" y="${ly}" width="${lw}" height="${lh}" rx="${lh / 2}" fill="${RED}"/>
</svg>
`;
}

// The SVG is used at any size, so it isn't snapped to a pixel grid.
await writeFile(join(ROOT, 'icons/icon.svg'), draw({ size: 512, tile: 'rounded', snap: false }));

const profile = await mkdtemp(join(tmpdir(), 'n1icons-'));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, userDataDir: profile, args: ['--no-first-run', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : [])] });
try {
  const page = await browser.newPage();
  for (const spec of SIZES) {
    await page.setViewport({ width: spec.size, height: spec.size, deviceScaleFactor: 1 });
    await page.setContent(`<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block}</style>${draw(spec)}`);
    await page.screenshot({
      path: join(ROOT, 'icons', spec.file),
      omitBackground: spec.tile !== 'full',
      clip: { x: 0, y: 0, width: spec.size, height: spec.size },
    });
    console.log('wrote icons/' + spec.file);
  }
} finally {
  await browser.close();
  await rm(profile, { recursive: true, force: true });
}
console.log('wrote icons/icon.svg');
