import { defineConfig } from 'vite';

export default defineConfig({
  publicDir: false,
  build: {
    target: 'es2022',
    outDir: 'dist-admin',
    emptyOutDir: false,
    lib: {
      entry: '../infra/cloudflare/admin-pages.ts',
      formats: ['es'],
      fileName: () => '_worker.js',
    },
  },
});
