import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { rcedit } from 'rcedit';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repo = path.resolve(root, '..');
const outRoot = path.join(repo, 'release');
const appDir = process.env.SOFTDECK_APP_DIR || path.join(outRoot, 'SoftDeck-win-x64');
const electronDist = path.join(repo, 'node_modules', 'electron', 'dist');
const wsDir = path.join(repo, 'node_modules', 'ws');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

if (!fs.existsSync(path.join(electronDist, 'electron.exe'))) {
  console.error('electron dist not found; run npm install first');
  process.exit(1);
}
for (const required of [
  'dist-electron/main.cjs',
  'dist-electron/preload.cjs',
  'dist/renderer/index.html',
  'resources/softdeck-agent.ps1',
  'resources/softdeck-apps.ps1',
  'resources/icon.png',
  'resources/icon.ico',
]) {
  if (!fs.existsSync(path.join(root, required))) {
    console.error('missing build output: ' + required + ' (run npm run build first)');
    process.exit(1);
  }
}

fs.rmSync(appDir, { recursive: true, force: true });
fs.mkdirSync(appDir, { recursive: true });
fs.cpSync(electronDist, appDir, { recursive: true });
fs.renameSync(path.join(appDir, 'electron.exe'), path.join(appDir, 'SoftDeck.exe'));
for (const name of ['resources/default_app.asar']) {
  fs.rmSync(path.join(appDir, name), { force: true });
}

const app = path.join(appDir, 'resources', 'app');
fs.mkdirSync(path.join(app, 'node_modules'), { recursive: true });
fs.cpSync(path.join(root, 'dist'), path.join(app, 'dist'), { recursive: true });
fs.cpSync(path.join(root, 'dist-electron'), path.join(app, 'dist-electron'), { recursive: true });
fs.cpSync(path.join(root, 'resources'), path.join(app, 'resources'), { recursive: true });
fs.cpSync(wsDir, path.join(app, 'node_modules', 'ws'), { recursive: true });

const appPkg = {
  name: 'softdeck-desktop',
  productName: 'SoftDeck',
  version: pkg.version,
  private: true,
  description: 'SoftDeck - Windows companion app',
  main: 'dist-electron/main.cjs',
};
fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify(appPkg, null, 2));

// Put the SoftDeck icon and version info into SoftDeck.exe (the Electron binary).
const exe = path.join(appDir, 'SoftDeck.exe');
await rcedit(exe, {
  icon: path.join(root, 'resources', 'icon.ico'),
  'file-version': pkg.version + '.0',
  'product-version': pkg.version + '.0',
  'version-string': {
    ProductName: 'SoftDeck',
    FileDescription: 'SoftDeck',
    CompanyName: 'SoftDeck',
    LegalCopyright: 'SoftDeck',
    OriginalFilename: 'SoftDeck.exe',
    InternalName: 'SoftDeck',
  },
});

console.log('PACKAGED=' + appDir);
console.log('EXE=' + exe + ' (' + Math.round(fs.statSync(exe).size / 1024) + ' KB)');
