// Uploads release assets with retry. Usage: node tools/gh-upload-release.mjs <owner/repo> <releaseId> <file=assetName[:contentType]>...
import { execFileSync, execSync } from 'node:child_process';
import fs from 'node:fs';

const [repo, releaseId, ...specs] = process.argv.slice(2);
if (!repo || !releaseId || !specs.length) {
  console.error('usage: gh-upload-release.mjs owner/repo releaseId file=name[:type] ...');
  process.exit(1);
}
const token = execSync('git credential-manager get', { input: 'protocol=https\nhost=github.com\n\n' })
  .toString()
  .split(/\r?\n/)
  .find((line) => line.startsWith('password='))
  ?.slice('password='.length);
if (!token) {
  console.error('no GitHub token in credential manager');
  process.exit(1);
}
const api = `https://api.github.com/repos/${repo}/releases/${releaseId}/assets`;
const uploadRoot = `https://uploads.github.com/repos/${repo}/releases/${releaseId}/assets`;
const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' };

async function listAssets() {
  const res = await fetch(api + '?per_page=100', { headers });
  if (!res.ok) throw new Error('list assets: HTTP ' + res.status);
  return res.json();
}

const log = (text) => console.log(new Date().toISOString().slice(11, 19) + ' ' + text);

for (const spec of specs) {
  const eq = spec.indexOf('=');
  const file = spec.slice(0, eq);
  const rest = spec.slice(eq + 1);
  const colon = rest.indexOf(':');
  const name = colon >= 0 ? rest.slice(0, colon) : rest;
  const type = colon >= 0 ? rest.slice(colon + 1) : 'application/octet-stream';
  const size = fs.statSync(file).size;
  let done = false;
  for (let attempt = 1; attempt <= 40 && !done; attempt++) {
    let assets = await listAssets();
    const mine = assets.filter((a) => a.name === name);
    if (mine.some((a) => a.state === 'uploaded')) {
      log(`DONE ${name} (${mine.find((a) => a.state === 'uploaded').size} bytes)`);
      done = true;
      break;
    }
    for (const a of mine) {
      log(`delete partial ${name} id=${a.id} state=${a.state}`);
      await fetch(api + '/' + a.id, { method: 'DELETE', headers });
    }
    log(`TRY ${attempt} ${name} (${size} bytes)`);
    try {
      execFileSync(
        'curl',
        [
          '-sS', '--http1.1', '-m', '2400', '-X', 'POST',
          '-H', `Authorization: Bearer ${token}`,
          '-H', `Content-Type: ${type}`,
          '--data-binary', '@' + file,
          `${uploadRoot}?name=${encodeURIComponent(name)}`,
          '-o', '/dev/null',
        ],
        { stdio: ['ignore', 'inherit', 'inherit'] },
      );
    } catch (error) {
      log(`attempt ${attempt} failed: ${error.status ?? error.message}`);
    }
    await new Promise((r) => setTimeout(r, 5000));
  }
  if (!done) {
    const assets = await listAssets();
    done = assets.some((a) => a.name === name && a.state === 'uploaded');
  }
  if (!done) {
    log(`FAILED ${name}`);
    process.exitCode = 1;
  }
}
log('ALL_DONE');
