import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { handleLocalBridgeRequest } from './scripts/local-bridge.mjs';
import { wireValidatorsPlugin } from './scripts/wire-validators-plugin.ts';

function finweaveLocalBridgePlugin(): Plugin {
  const attach = (middlewares: any) => {
    middlewares.use((req: any, res: any, next: any) => {
      if (req.url?.startsWith('/__local/')) {
        void handleLocalBridgeRequest(req, res).then((handled: boolean) => {
          if (!handled) next();
        }, next);
        return;
      }
      next();
    });
  };
  return {
    name: 'finweave-local-bridge',
    configureServer(server) { attach(server.middlewares); },
    configurePreviewServer(server) { attach(server.middlewares); },
    closeBundle() {
      if (process.env.VITE_DATA_MODE === 'backend') {
        rmSync(resolve('dist/mockServiceWorker.js'), { force: true });
      }
    },
  };
}

export default defineConfig({
  build: {
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, '/');
          if (normalized.includes('/node_modules/recharts') || normalized.includes('/node_modules/d3-') || normalized.includes('/node_modules/victory-vendor')) return 'vendor-charts';
          if (normalized.includes('/node_modules/gsap')) return 'vendor-gsap';
          if (normalized.endsWith('/src/configure-validation.ts') || normalized.includes('/node_modules/zod') || normalized.includes('/node_modules/ajv')) return 'vendor-validation';
          if (normalized.includes('/node_modules/lucide-react')) return 'vendor-ui';
          return undefined;
        },
      },
    },
  },
  cacheDir: process.env.FINWEAVE_VITE_CACHE || 'node_modules/.vite',
  plugins: [react(), finweaveLocalBridgePlugin(), wireValidatorsPlugin()],
  server: {
    port: 5173,
    strictPort: true,
    watch: { ignored: ['**/android/**', '**/dist*/**', '**/.local/**'] },
    proxy: {
      '/v2': {
        target: 'http://127.0.0.1:4310',
        changeOrigin: true,
        configure: (proxy) => proxy.on('proxyReq', (outgoing, request) => {
          if (request.headers.origin === 'http://127.0.0.1:5173' || request.headers.origin === 'http://localhost:5173') {
            outgoing.setHeader('Origin', 'http://127.0.0.1:4310');
          }
        }),
      },
    },
  },
  test: { include: ['tests/**/*.unit.test.ts'] },
});

