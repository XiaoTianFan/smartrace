import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { defineConfig } from 'vite';
import { compactStudies } from './scripts/pack-studies';
import { compactTracks } from './scripts/pack-catalog';
import { checkDriveHeader, requireDriveAssets } from './scripts/drive-assets';

export default defineConfig(({ command }) => {
  // Serve each immutable model, probe, texture and lap from its own cache key.
  // Updating a circuit must not invalidate unrelated cars or stock replays.
  const files: Record<string, string> = {};
  if (command === 'build') {
    for (const file of readdirSync('public/drive', { recursive: true, withFileTypes: true })) {
      if (!file.isFile()) continue;
      const path = join(file.parentPath, file.name).replaceAll('\\', '/');
      const data = readFileSync(path);
      checkDriveHeader(path, data);
      const digest = createHash('sha256').update(data).digest('hex').slice(0, 16);
      const url = path.slice('public'.length);
      files[url] = '/assets/' + digest + url;
    }
    const catalog = JSON.parse(readFileSync('src/data/optimized-setups.json', 'utf8'));
    requireDriveAssets(files, catalog.records);
  }
  return {
    server: { host: '0.0.0.0', allowedHosts: true },
    build: {
      target: 'es2022', sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            // Model and sound hashes change the app entry. Keep the
            // stable UI runtime in its own preloaded, immutable file.
            if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react-runtime';
            // Split the renderer at Three's public core and WebGL entry points.
            // These three lazy modules have only vendor dependencies. A livery,
            // lens or circuit edit can then reuse the entire renderer library.
            if (id.includes('/node_modules/three/')) {
              if (id.endsWith('/build/three.core.js')) return 'three-core';
              if (id.endsWith('/build/three.module.js')) return 'three-webgl';
              return 'three-assets';
            }
            if (id.startsWith('\0smartrace-data/')) return id.split('/').pop();
            // Both tables use a circuit ID as the source filename. Keep the
            // lazy imports distinct even if their short digests sort differently.
            const chart = id.match(/\/src\/data\/(qualifying-years|elapsed)\/([\w-]+)\.json$/);
            if (chart) return 'chart-' + chart[1] + '-' + chart[2];
            if (id.endsWith('/src/lib/trackWire.ts')) return 'coordinates';
            if (id.endsWith('/src/lib/splineWire.ts')) return 'coordinates';
          },
        },
      },
    },
    define: { __DRIVE_FILES__: JSON.stringify(files) },
    plugins: [compactTracks(), compactStudies(), {
      name: 'instrument-fonts',
      apply: 'build',
      transformIndexHtml(_, {bundle}) {
        // Discover the six faces already used by the map and instruments
        // before the first SVG layout. Reuse the CSS files' exact hashes.
        return Object.keys(bundle ?? {})
          .filter(file => /\/(?:barlow-condensed|ibm-plex-mono)-latin-\d+-normal-[\w-]+\.woff2$/.test(file))
          .sort()
          .map(file => ({
            tag: 'link',
            attrs: {rel:'preload', as:'font', type:'font/woff2', href:'/'+file, crossorigin:'', fetchpriority:'low'},
          }));
      },
    }, {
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
