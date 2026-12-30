// Builds the SoftDeck logo and all app icons from vector sources.
// Usage: node tools/brand.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import pngToIco from 'png-to-ico';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const brandDir = path.join(root, 'brand');
fs.mkdirSync(brandDir, { recursive: true });

const TILE = 236;
const GAP = 66;
const START = (1024 - (TILE * 2 + GAP)) / 2;
const R = 64;

function tiles({ mono = false, scale = 1, cx = 512, cy = 512 } = {}) {
  const t = TILE * scale;
  const g = GAP * scale;
  const r = R * scale;
  const x0 = cx - (t * 2 + g) / 2;
  const y0 = cy - (t * 2 + g) / 2;
  const pos = [
    [x0, y0],
    [x0 + t + g, y0],
    [x0, y0 + t + g],
    [x0 + t + g, y0 + t + g],
  ];
  if (mono) {
    return pos
      .map(([x, y], i) =>
        i === 0
          ? `<rect x="${x}" y="${y}" width="${t}" height="${t}" rx="${r}" fill="#ffffff"/>`
          : `<rect x="${x}" y="${y}" width="${t}" height="${t}" rx="${r}" fill="none" stroke="#ffffff" stroke-width="${26 * scale}" stroke-opacity="0.92"/>`,
      )
      .join('\n    ');
  }
  const glass = pos
    .slice(1)
    .map(
      ([x, y]) =>
        `<rect x="${x}" y="${y}" width="${t}" height="${t}" rx="${r}" fill="url(#glass)" stroke="#cfe0ff" stroke-opacity="0.78" stroke-width="${11 * scale}"/>`,
    )
    .join('\n    ');
  const [ax, ay] = pos[0];
  return `
    <rect x="${ax}" y="${ay}" width="${t}" height="${t}" rx="${r}" fill="#5b7dff" opacity="0.55" filter="url(#soft)"/>
    <rect x="${ax}" y="${ay}" width="${t}" height="${t}" rx="${r}" fill="url(#hot)"/>
    <rect x="${ax}" y="${ay}" width="${t}" height="${t * 0.46}" rx="${r}" fill="#ffffff" opacity="0.18"/>
    ${glass}`;
}

function defs() {
  return `<defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0a1030"/>
      <stop offset="0.55" stop-color="#080a20"/>
      <stop offset="1" stop-color="#150a36"/>
    </linearGradient>
    <radialGradient id="glowA" cx="0.22" cy="0.18" r="0.62">
      <stop offset="0" stop-color="#4f7dff" stop-opacity="0.7"/>
      <stop offset="1" stop-color="#4f7dff" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="glowB" cx="0.82" cy="0.84" r="0.62">
      <stop offset="0" stop-color="#b56bff" stop-opacity="0.68"/>
      <stop offset="1" stop-color="#b56bff" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="hot" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#59c2ff"/>
      <stop offset="0.5" stop-color="#6e8bff"/>
      <stop offset="1" stop-color="#b56bff"/>
    </linearGradient>
    <linearGradient id="glass" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#cfe0ff" stop-opacity="0.34"/>
      <stop offset="1" stop-color="#9bb4ff" stop-opacity="0.12"/>
    </linearGradient>
    <filter id="soft" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="26"/>
    </filter>
  </defs>`;
}

// Full icon: dark glass badge with a 2x2 deck of keys.
const iconSvg = (radius = 228) => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  ${defs()}
  <rect x="0" y="0" width="1024" height="1024" rx="${radius}" fill="url(#bg)"/>
  <rect x="0" y="0" width="1024" height="1024" rx="${radius}" fill="url(#glowA)"/>
  <rect x="0" y="0" width="1024" height="1024" rx="${radius}" fill="url(#glowB)"/>
  <g>${tiles()}</g>
  <rect x="14" y="14" width="996" height="996" rx="${Math.max(8, radius - 12)}" fill="none" stroke="#ffffff" stroke-opacity="0.16" stroke-width="10"/>
</svg>`;

// Mark only, transparent background, fits the adaptive icon safe zone.
const markSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  ${defs()}
  <g>${tiles({ scale: 0.86 })}</g>
</svg>`;

const markMonoSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <g>${tiles({ mono: true, scale: 0.86 })}</g>
</svg>`;

// Opaque background layer for Android adaptive icons.
const bgSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  ${defs()}
  <rect x="0" y="0" width="1024" height="1024" fill="url(#bg)"/>
  <rect x="0" y="0" width="1024" height="1024" fill="url(#glowA)"/>
  <rect x="0" y="0" width="1024" height="1024" fill="url(#glowB)"/>
</svg>`;

// Splash: dark background with the mark in the center.
const splashSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  ${defs()}
  <rect x="0" y="0" width="1024" height="1024" fill="url(#bg)"/>
  <rect x="0" y="0" width="1024" height="1024" fill="url(#glowA)"/>
  <rect x="0" y="0" width="1024" height="1024" fill="url(#glowB)"/>
  <g>${tiles({ scale: 0.62 })}</g>
</svg>`;

for (const [name, svg] of [
  ['icon.svg', iconSvg()],
  ['icon-round.svg', iconSvg(512)],
  ['mark.svg', markSvg],
  ['mark-mono.svg', markMonoSvg],
  ['background.svg', bgSvg],
  ['splash.svg', splashSvg],
]) {
  fs.writeFileSync(path.join(brandDir, name), svg, 'utf8');
}

const render = (svg, size) => sharp(Buffer.from(svg)).resize(size, size).png().toBuffer();

async function writePng(file, svg, size) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp(await render(svg, size)).png({ compressionLevel: 9 }).toFile(file);
}

async function writeWebp(file, svg, size) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await sharp(await render(svg, size)).webp({ quality: 95 }).toFile(file);
}

const svgs = {
  icon: iconSvg(),
  round: iconSvg(512),
  mark: markSvg,
  mono: markMonoSvg,
  bg: bgSvg,
  splash: splashSvg,
};

// --- Mobile (Expo assets) ---
const assets = path.join(root, 'mobile', 'assets');
await writePng(path.join(assets, 'icon.png'), svgs.icon, 1024);
await writePng(path.join(assets, 'splash-icon.png'), svgs.splash, 1024);
await writePng(path.join(assets, 'favicon.png'), svgs.icon, 48);
await writePng(path.join(assets, 'android-icon-foreground.png'), svgs.mark, 512);
await writePng(path.join(assets, 'android-icon-monochrome.png'), svgs.mono, 432);
await writePng(path.join(assets, 'android-icon-background.png'), svgs.bg, 512);
await writePng(path.join(assets, 'logo-mark.png'), svgs.mark, 256);

// --- Android prebuilt project resources ---
const res = path.join(root, 'mobile', 'android', 'app', 'src', 'main', 'res');
const density = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(density)) {
  const dir = path.join(res, `mipmap-${d}`);
  await writeWebp(path.join(dir, 'ic_launcher.webp'), svgs.icon, Math.round(48 * k));
  await writeWebp(path.join(dir, 'ic_launcher_round.webp'), svgs.round, Math.round(48 * k));
  await writeWebp(path.join(dir, 'ic_launcher_foreground.webp'), svgs.mark, Math.round(108 * k));
  await writeWebp(path.join(dir, 'ic_launcher_monochrome.webp'), svgs.mono, Math.round(108 * k));
  await writePng(path.join(res, `drawable-${d}`, 'splashscreen_logo.png'), svgs.splash, Math.round(288 * k));
}

// --- Desktop ---
const resourcesDir = path.join(root, 'desktop', 'resources');
await writePng(path.join(resourcesDir, 'icon.png'), svgs.icon, 512);
const icoSizes = [16, 24, 32, 48, 64, 128, 256];
const icoBuffers = [];
for (const size of icoSizes) icoBuffers.push(await render(svgs.icon, size));
fs.writeFileSync(path.join(resourcesDir, 'icon.ico'), await pngToIco(icoBuffers));

console.log('Brand icons generated.');
