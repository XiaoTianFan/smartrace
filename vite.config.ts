import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { defineConfig } from 'vite';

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
  }
  return {
    server: { host: '0.0.0.0', allowedHosts: true },
    build: {
      target: 'es2022', sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.endsWith('/src/data/tracks-grandprix.json')) return 'grand-prix';
            if (id.endsWith('/src/data/tracks.json')) return 'indianapolis';
            if (id.endsWith('/src/data/optimized-setups.json')) return 'setups';
          },
        },
      },
    },
    define: { __DRIVE_FILES__: JSON.stringify(files) },
    plugins: [{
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
