// Builds the Windows installer (release/SoftDeck-Setup-<version>.exe) with NSIS.
// NSIS is expected in tools/nsis/nsis-*/makensis.exe or set MAKENSIS to its path.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const repo = path.resolve(root, '..');
const installerDir = path.join(root, 'installer');

function findMakensis() {
  if (process.env.MAKENSIS && fs.existsSync(process.env.MAKENSIS)) return process.env.MAKENSIS;
  const tools = path.join(repo, 'tools', 'nsis');
  if (fs.existsSync(tools)) {
    for (const name of fs.readdirSync(tools)) {
      const candidate = path.join(tools, name, 'makensis.exe');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return 'makensis';
}

const appDir = process.env.SOFTDECK_APP_DIR || path.join(repo, 'release', 'SoftDeck-win-x64');
if (!fs.existsSync(path.join(appDir, 'SoftDeck.exe'))) {
  console.error('missing ' + path.join(appDir, 'SoftDeck.exe') + ' (run npm run package:desktop first)');
  process.exit(1);
}

const makensis = findMakensis();
console.log('MAKENSIS=' + makensis);
execFileSync(makensis, ['/V2', '/DAPP_DIR=' + appDir, 'installer.nsi'], { cwd: installerDir, stdio: 'inherit' });

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const setup = path.join(repo, 'release', `SoftDeck-Setup-${pkg.version}.exe`);
if (!fs.existsSync(setup)) {
  console.error('installer was not created: ' + setup);
  process.exit(1);
}
console.log('SETUP=' + setup + ' (' + (fs.statSync(setup).size / 1024 / 1024).toFixed(1) + ' MB)');
