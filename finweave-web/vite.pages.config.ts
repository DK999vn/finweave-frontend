import {defineConfig} from 'vite';

export default defineConfig({
  publicDir:false,
  build:{
    target:'es2022',
    outDir:'dist',
    emptyOutDir:false,
    lib:{entry:'../infra/cloudflare/pages.ts',formats:['es'],fileName:()=>'_worker.js'},
  },
});
