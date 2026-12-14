import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite configuration for the Cubik Spaces designer (frontend).
// - base './' lets the built site run from any folder (or as a static demo).
// - /api requests are proxied to the Node/Express server during development.
export default defineConfig({
  plugins: [react()],
  base: './',
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
      '/uploads': 'http://localhost:4000',
    },
  },
  build: {
    chunkSizeWarningLimit: 2500,
  },
});
