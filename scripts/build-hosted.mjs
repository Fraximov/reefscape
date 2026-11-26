import { readFile, readdir, mkdir, rename, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

const manifest = JSON.parse(await readFile('.openai/hosting.json', 'utf8'));
const assets = await readdir('dist');
await mkdir('dist/client', { recursive: true });
await mkdir('dist/server', { recursive: true });
await Promise.all(assets.map((asset) => rename(`dist/${asset}`, `dist/client/${asset}`)));
await build({ entryPoints: ['src/server/cloudWorker.ts'], outfile: 'dist/server/index.js', bundle: true, format: 'esm', target: 'es2022', minify: true });
await writeFile('dist/server/wrangler.json', JSON.stringify({
  name: 'reefscape-studio',
  main: './index.js',
  compatibility_date: '2026-11-26',
  assets: { directory: '../client', binding: 'ASSETS', run_worker_first: ['/api/reefscape/*', '/share/*'] },
  r2_buckets: [{ binding: manifest.r2, bucket_name: 'site-creator-r2' }],
}));
