import { promises as fs } from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const BUILD_VERSION = Date.now().toString(36);

function releaseStampPlugin(): Plugin {
  return {
    name: 'moialbum-release-stamp',
    async closeBundle() {
      const distDir = path.resolve(import.meta.dirname, 'dist');
      await fs.writeFile(
        path.join(distDir, 'release.json'),
        JSON.stringify({ version: BUILD_VERSION })
      );

      const swPath = path.join(distDir, 'sw.js');
      try {
        const sw = await fs.readFile(swPath, 'utf8');
        await fs.writeFile(
          swPath,
          sw.replace(/__APP_VERSION__/g, BUILD_VERSION)
        );
      } catch {
        // sw.js may not exist in non-prod contexts
      }
    },
  };
}

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(BUILD_VERSION),
  },
  plugins: [releaseStampPlugin()],
  esbuild: {
    jsx: 'automatic',
    jsxImportSource: 'preact',
  },
  build: {
    target: 'es2022',
    minify: 'esbuild',
    cssMinify: true,
    sourcemap: false,
  },
  server: {
    proxy: {
      '/api': 'http://localhost:8080',
      '/data': 'http://localhost:8080',
      '/media': 'http://localhost:8080',
    },
  },
});
