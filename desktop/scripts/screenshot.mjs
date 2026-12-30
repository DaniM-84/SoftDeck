import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const electron = require('electron');
const out = process.argv[2] || path.join(os.tmpdir(), 'softdeck-desktop.png');
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'softdeck-data-'));
const seed = process.argv[3];
if (seed && fs.existsSync(seed)) fs.copyFileSync(seed, path.join(dataDir, 'settings.json'));

const code = await new Promise((resolve) => {
  const child = spawn(electron, [root], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, SOFTDECK_SCREENSHOT: out, SOFTDECK_DATA_DIR: dataDir },
  });
  child.on('close', (c) => resolve(c ?? 1));
});
fs.rmSync(dataDir, { recursive: true, force: true });
if (code === 0 && fs.existsSync(out)) {
  console.log('SCREENSHOT=' + out);
  process.exit(0);
}
console.error('screenshot failed, exit code ' + code);
process.exit(1);
