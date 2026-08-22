// CHANGELOG
// v0.1 — Initial: Basic Vite config for Phaser + TypeScript game

import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 3000,
    open: true,
  },
  build: {
    target: 'esnext',
    chunkSizeWarningLimit: 2000,
  },
});
