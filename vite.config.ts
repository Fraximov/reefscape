import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => ({
  base: (loadEnv(mode, '.').VITE_BASE_PATH ?? '').replace(/\/+$/, '') + '/',
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'reefscape-store-reload',
      handleHotUpdate({ file, server }) {
        if (!file.replaceAll('\\', '/').endsWith('/src/store/useStudioStore.ts')) return;
        // Start a fresh persistence subscription whenever the store implementation changes.
        server.ws.send({ type: 'full-reload' });
        return [];
      },
    },
  ],
  optimizeDeps: {
    // Prebundle dependencies loaded on demand so opening a tool doesn't reload the preview.
    include: ['@dimforge/rapier3d-compat', 'three/addons/exporters/STLExporter.js'],
  },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/three/build/')) return 'three';
        },
      },
    },
  },
}));
