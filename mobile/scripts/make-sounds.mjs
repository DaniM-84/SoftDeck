// Generates the three small WAV sound packs used for button feedback.
// Run with: node scripts/make-sounds.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sounds');
fs.mkdirSync(outDir, { recursive: true });

const RATE = 22050;

function writeWav(name, samples) {
  const data = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    data.writeInt16LE(Math.round(clamped * 32767), i * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  fs.writeFileSync(path.join(outDir, name), Buffer.concat([header, data]));
  console.log('wrote', name, data.length + 44, 'bytes');
}

function tone(durationSec, fn) {
  const total = Math.floor(RATE * durationSec);
  const out = new Float32Array(total);
  for (let i = 0; i < total; i++) out[i] = fn(i / RATE, i / total);
  return out;
}

// chime: two soft bell notes (E6 then A6)
writeWav(
  'chime.wav',
  tone(0.36, (time, progress) => {
    const second = time > 0.11;
    const t = second ? time - 0.11 : time;
    const freq = second ? 1760 : 1318.5;
    const env = Math.exp(-t * 14);
    const body = Math.sin(2 * Math.PI * freq * t) + 0.35 * Math.sin(2 * Math.PI * freq * 2 * t);
    return body * env * 0.42 * (1 - progress * 0.2);
  }),
);

// blip: short bright click
writeWav(
  'blip.wav',
  tone(0.09, (time) => {
    const env = Math.exp(-time * 46);
    return (Math.sin(2 * Math.PI * 1240 * time) * 0.7 + Math.sin(2 * Math.PI * 2480 * time) * 0.2) * env * 0.5;
  }),
);

// pulse: low rising thump
writeWav(
  'pulse.wav',
  tone(0.16, (time, progress) => {
    const freq = 330 + 260 * progress;
    const env = Math.sin(Math.PI * Math.min(1, progress * 1.15)) * Math.exp(-time * 9);
    return (Math.sin(2 * Math.PI * freq * time) + 0.25 * Math.sin(2 * Math.PI * freq * 0.5 * time)) * env * 0.55;
  }),
);
