import { defineConfig, type Plugin } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { handleLocalBridgeRequest } from './scripts/local-bridge.mjs';
import { wireValidatorsPlugin } from './scripts/wire-validators-plugin.ts';
import { landingDevPlugin } from './scripts/landing-dev-plugin.ts';

function finweaveLocalBridgePlugin(stripMsw: boolean): Plugin {
  let resolvedOutDir = resolve('dist');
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
    configResolved(cfg) {
      resolvedOutDir = resolve(cfg.root, cfg.build.outDir);
    },
    configureServer(server) { attach(server.middlewares); },
    configurePreviewServer(server) { attach(server.middlewares); },
    closeBundle() {
      if (stripMsw) {
        rmSync(resolve(resolvedOutDir, 'mockServiceWorker.js'), { force: true });
      }
    },
  };
}

// Ports can be shifted (tools/local-app.mjs with FINWEAVE_LOCAL_PORT_OFFSET) to run beside another local stack.
const webPort = Number(process.env.FINWEAVE_WEB_PORT || 5173);
const userApi = 'http://127.0.0.1:' + Number(process.env.FINWEAVE_USER_API_PORT || 4310);
export default defineConfig(({ command }) => {
  const isMockBuild = process.env.VITE_DATA_MODE === 'synthetic_mock';
  const includeDesign = command === 'serve' || isMockBuild || process.env.VITE_ENABLE_DESIGN === 'true';
  const stripMsw = command === 'build' && !isMockBuild;

  return {
    define: {
      __FW_INCLUDE_DESIGN__: JSON.stringify(includeDesign),
    },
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
    plugins: [react(), finweaveLocalBridgePlugin(stripMsw), wireValidatorsPlugin(), landingDevPlugin()],
    server: {
      port: webPort,
      strictPort: true,
      watch: { ignored: ['**/android/**', '**/dist*/**', '**/.local/**'] },
      // M07-T01: web import hàm thuần dùng chung ở ../packages/domain (code-structure.md D-CODE-01); chỉ mở đúng thư mục này.
      fs: { allow: ['.', '../packages/domain'] },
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
  };
});

