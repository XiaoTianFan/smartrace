import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { defineConfig } from 'vite';
import { compactTracks } from './scripts/pack-catalog';

export default defineConfig(({ command }) => {
  // Serve each immutable model, probe, texture and lap from its own cache key.
  // Updating a circuit must not invalidate unrelated cars or stock replays.
  const files: Record<string, string> = {};
  if (command === 'build') {
    for (const file of readdirSync('public/drive', { recursive: true, withFileTypes: true })) {
      if (!file.isFile()) continue;
      const path = join(file.parentPath, file.name).replaceAll('\\', '/');
      const digest = createHash('sha256').update(readFileSync(path)).digest('hex').slice(0, 16);
      const url = path.slice('public'.length);
      files[url] = '/assets/' + digest + url;
    }
    // A deployment ignore rule can remove one class of asset before Vite
    // starts. Fail the build rather than publishing a broken driving view.
    const catalog = JSON.parse(readFileSync('src/data/optimized-setups.json', 'utf8'));
    const required = new Set<string>();
    for (const {trackId, vehicleId, direction} of catalog.records) {
      required.add('/drive/models/' + vehicleId + '.glb');
      required.add('/drive/circuits/' + trackId + '.glb');
      required.add('/drive/laps/' + [trackId, vehicleId, direction].join('.') + '.slp');
    }
    const missing = [...required].filter(url => !files[url]);
    if (missing.length) throw new Error('Missing production replay assets: ' + missing.join(', '));
  }
  return {
    server: { host: '0.0.0.0', allowedHosts: true },
    build: {
      target: 'es2022', sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.startsWith('\0smartplay-data/')) return id.split('/').pop();
            if (id.endsWith('/src/lib/trackWire.ts')) return 'coordinates';
            if (id.endsWith('/src/data/optimized-setups.json')) return 'setups';
          },
        },
      },
    },
    define: { __DRIVE_FILES__: JSON.stringify(files) },
    plugins: [compactTracks(), {
      name: 'content-addressed-drive',
      apply: 'build',
      writeBundle(output) {
        for (const [source, target] of Object.entries(files)) {
          const dest = join(output.dir!, target);
          mkdirSync(dirname(dest), {recursive: true});
          renameSync(join(output.dir!, source), dest);
        }
      },
    }],
  };
});
