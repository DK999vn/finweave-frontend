import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { handleLocalBridgeRequest } from './scripts/local-bridge.mjs';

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
  };
}

export default defineConfig({
  build: { target: 'chrome120' },
  cacheDir: process.env.FINWEAVE_VITE_CACHE || 'node_modules/.vite',
  plugins: [react(), finweaveLocalBridgePlugin()],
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

