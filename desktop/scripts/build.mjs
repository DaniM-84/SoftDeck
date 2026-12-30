import { build as esbuild } from 'esbuild';
import { build as viteBuild } from 'vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const skipMain = process.argv.includes('--renderer-only');

if (!skipMain) {
  const common = {
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    external: ['electron', 'ws'],
    sourcemap: false,
    logLevel: 'warning',
  };
  await esbuild({
    ...common,
    entryPoints: [path.join(root, 'src/main/main.ts')],
    outfile: path.join(root, 'dist-electron/main.cjs'),
  });
  await esbuild({
    ...common,
    entryPoints: [path.join(root, 'src/preload/preload.ts')],
    outfile: path.join(root, 'dist-electron/preload.cjs'),
  });
  console.log('main + preload bundled');
}

await viteBuild({ root, configFile: path.join(root, 'vite.config.ts'), logLevel: 'warn' });
console.log('renderer built');
