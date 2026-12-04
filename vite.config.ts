import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const VIRTUAL_PHOTOS_ID = 'virtual:photos-manifest';
const RESOLVED_VIRTUAL_PHOTOS_ID = '\0' + VIRTUAL_PHOTOS_ID;
const IMAGE_EXT_RE = /\.(jpe?g|png|webp|avif|gif)$/i;

function scanPublicPhotos(photosDir: string) {
  if (!fs.existsSync(photosDir)) return [];

  const files = fs
    .readdirSync(photosDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && IMAGE_EXT_RE.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));

  return files.map((filename, index) => ({
    id: index + 1,
    src: `./photos/${encodeURIComponent(filename)}`,
    label: path.parse(filename).name,
  }));
}

function photosManifestPlugin(): Plugin {
  const photosDir = path.resolve(__dirname, 'public/photos');

  return {
    name: 'photos-manifest',
    resolveId(id) {
      if (id === VIRTUAL_PHOTOS_ID) return RESOLVED_VIRTUAL_PHOTOS_ID;
      return null;
    },
    load(id) {
      if (id === RESOLVED_VIRTUAL_PHOTOS_ID) {
        const items = scanPublicPhotos(photosDir);
        return `export default ${JSON.stringify(items)};`;
      }
      return null;
    },
    configureServer(server) {
      server.watcher.add(photosDir);

      const handlePhotoChange = (changedPath: string) => {
        const resolved = path.resolve(changedPath);
        if (!resolved.startsWith(photosDir)) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_PHOTOS_ID);
        if (mod) {
          server.moduleGraph.invalidateModule(mod);
        }
        server.ws.send({ type: 'full-reload' });
      };

      server.watcher.on('add', handlePhotoChange);
      server.watcher.on('unlink', handlePhotoChange);
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react(), photosManifestPlugin()],
  server: {
    host: '127.0.0.1',
  },
});
