import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import * as path from 'path';
import { kelanaSplash } from '../../packages/ui/splash/plugin.mjs';

const rendererPort = Number(process.env.VITE_PORT || 5173);

export default defineConfig({
  plugins: [react(), kelanaSplash({ label: 'Kelana Photobooth', guest: ['/admin(/|$)', 'Booth Admin'], slow: 'Masih memuat. Cek koneksi internet.' })],
  root: path.resolve(__dirname, 'renderer'),
  envDir: path.resolve(__dirname, '../..'),
  base: './',
  build: {
    outDir: path.resolve(__dirname, 'dist/renderer'),
    emptyOutDir: true,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'renderer/src'),
    },
  },
  server: {
    port: rendererPort,
    strictPort: true,
    host: '0.0.0.0',
  },
});
