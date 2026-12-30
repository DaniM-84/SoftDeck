import sharp from 'sharp';
import path from 'node:path';

const root = process.cwd();
const out = path.join(root, 'tools', 'brand-preview.png');
const files = [
  'mobile/assets/icon.png',
  'mobile/assets/android-icon-foreground.png',
  'mobile/assets/android-icon-monochrome.png',
  'mobile/assets/splash-icon.png',
];
const size = 256;
const panels = [];
for (const f of files) {
  const png = await sharp(path.join(root, f)).resize(size, size).png().toBuffer();
  panels.push(await sharp({ create: { width: size, height: size, channels: 3, background: f.includes('mono') ? '#30395c' : '#151a33' } }).composite([{ input: png }]).png().toBuffer());
}
await sharp({ create: { width: size * 4, height: size, channels: 3, background: '#151a33' } })
  .composite(panels.map((input, i) => ({ input, left: i * size, top: 0 })))
  .png()
  .toFile(out);
// Small sizes for the shortcut/phone icon check.
const small = await Promise.all([16, 32, 48].map((s) => sharp(path.join(root, 'mobile/assets/icon.png')).resize(s, s).png().toBuffer()));
const smallPanels = [];
for (const [i, png] of small.entries()) {
  smallPanels.push({
    input: await sharp({ create: { width: 64, height: 64, channels: 3, background: '#151a33' } }).composite([{ input: png, gravity: 'center' }]).png().toBuffer(),
    left: i * 64,
    top: 0,
  });
}
await sharp({ create: { width: 192, height: 64, channels: 3, background: '#151a33' } })
  .composite(smallPanels)
  .png()
  .toFile(path.join(root, 'tools', 'brand-preview-small.png'));
console.log('preview written');
