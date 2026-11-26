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

// Ports can be shifted (tools/local-app.mjs with FINWEAVE_LOCAL_PORT_OFFSET) to run beside another local stack.
const webPort = Number(process.env.FINWEAVE_WEB_PORT || 5173);
const userApi = 'http://127.0.0.1:' + Number(process.env.FINWEAVE_USER_API_PORT || 4310);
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
    port: webPort,
    strictPort: true,
    watch: { ignored: ['**/android/**', '**/dist*/**', '**/.local/**'] },
    proxy: {
      '/v2': {
        target: userApi,
        changeOrigin: true,
        configure: (proxy) => proxy.on('proxyReq', (outgoing, request) => {
          if (request.headers.origin === 'http://127.0.0.1:' + webPort || request.headers.origin === 'http://localhost:' + webPort) {
            outgoing.setHeader('Origin', userApi);
          }
        }),
      },
    },
  },
  test: { include: ['tests/**/*.unit.test.ts'] },
});

