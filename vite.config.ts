import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const VIRTUAL_ID = 'virtual:local-assets';
const RESOLVED_VIRTUAL_ID = '\0virtual:local-assets';
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|svg)$/i;

function scanFolder(rootDir: string, folder: string): Array<{ label: string; path: string }> {
  const fullDir = path.join(rootDir, folder);
  if (!fs.existsSync(fullDir)) return [];
  const entries = fs.readdirSync(fullDir, { withFileTypes: true });
  return entries
    .filter((e) => e.isFile() && IMAGE_EXT_RE.test(e.name))
    .map((e) => ({
      label: e.name.replace(/\.[^.]+$/, ''),
      path: `./assets/images/${folder}/${e.name}`,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function scanRootImages(rootDir: string): Array<{ label: string; path: string }> {
  if (!fs.existsSync(rootDir)) return [];
  return fs
    .readdirSync(rootDir, { withFileTypes: true })
    .filter((e) => e.isFile() && IMAGE_EXT_RE.test(e.name))
    .map((e) => ({
      label: e.name.replace(/\.[^.]+$/, ''),
      path: `./assets/images/${e.name}`,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

function localAssetsGalleryPlugin(): Plugin {
  const imagesDir = path.resolve(process.cwd(), 'public', 'assets', 'images');

  const generatePayload = () => {
    const rootItems = scanRootImages(imagesDir);
    const data = {
      characters: scanFolder(imagesDir, 'characters'),
      skills: scanFolder(imagesDir, 'skills'),
      elements: scanFolder(imagesDir, 'elements'),
      universes: [...scanFolder(imagesDir, 'universes'), ...rootItems],
    };
    return `export default ${JSON.stringify(data, null, 2)};`;
  };

  return {
    name: 'fma-local-assets-gallery',
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_VIRTUAL_ID;
      return null;
    },
    load(id) {
      if (id === RESOLVED_VIRTUAL_ID) {
        return generatePayload();
      }
      return null;
    },
    configureServer(server) {
      if (!fs.existsSync(imagesDir)) return;
      server.watcher.add(imagesDir);
      const onFsChange = (file: string) => {
        if (!file.startsWith(imagesDir)) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED_VIRTUAL_ID);
        if (mod) {
          server.moduleGraph.invalidateModule(mod);
        }
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('add', onFsChange);
      server.watcher.on('unlink', onFsChange);
    },
  };
}

const repoName = process.env.GITHUB_REPOSITORY?.split('/')[1];

export default defineConfig({
  base: process.env.GITHUB_ACTIONS && repoName ? `/${repoName}/` : './',
  plugins: [react(), tailwindcss(), localAssetsGalleryPlugin()],
});
