import {defineConfig} from 'vite';
import {readFileSync} from 'node:fs';

const config=readFileSync(new URL('../infra/cloudflare/wrangler.toml',import.meta.url),'utf8');
const upstream=config.match(/^UPSTREAM_BACKEND_URL\s*=\s*"([^"]+)"/m)?.[1];
if(!upstream||new URL(upstream).protocol!=='https:')throw Error('PAGES_UPSTREAM_REQUIRED');

export default defineConfig({
  define:{__FW_UPSTREAM__:JSON.stringify(upstream)},
  publicDir:false,
  build:{
    target:'es2022',
    outDir:'dist',
    emptyOutDir:false,
    lib:{entry:'../infra/cloudflare/pages.ts',formats:['es'],fileName:()=>'_worker.js'},
  },
});
