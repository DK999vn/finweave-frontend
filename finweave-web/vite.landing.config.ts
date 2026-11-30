// FR-LAND-04: landing build riêng, không import module nào của app. Ra dist/landing, phục vụ ở "/" qua worker của Pages
// (infra/cloudflare/pages.ts). Chạy sau `vite build` của app vì không xóa dist.
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'landing',
  base: '/landing/',
  publicDir: 'public',
  build: {
    target: 'es2022',
    outDir: '../dist/landing',
    emptyOutDir: true,
    assetsInlineLimit: 0,
  },
});
