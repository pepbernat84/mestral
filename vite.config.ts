import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import path from 'path';
import { readFileSync } from 'fs';

const pkg = JSON.parse(readFileSync(path.resolve(__dirname, 'package.json'), 'utf8')) as { version: string };

// https://vitejs.dev/config/
export default defineConfig({
  // Rutes relatives: l'app es pot publicar a l'arrel o en una subcarpeta
  // (https://centre.example/mestral/) sense tocar res.
  base: './',
  plugins: [react(), viteSingleFile()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
  },
  envPrefix: ['VITE_'],
  // Versió única per a tota l'app (vegeu src/version.ts)
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  build: {
    // Navegadors d'escriptori i mòbil raonablement recents
    target: ['es2021', 'chrome100', 'safari15'],
    minify: 'esbuild',
    // Els mapes de codi exposarien el codi font sencer al servidor públic
    sourcemap: false,
  },
});
