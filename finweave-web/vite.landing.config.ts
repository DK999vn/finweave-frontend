// FR-LAND-04: landing build riêng, không import module nào của app. Ra dist/landing, phục vụ ở "/" qua worker của Pages
// (infra/cloudflare/pages.ts). Chạy sau `vite build` của app vì không xóa dist.
import { defineConfig, type Plugin } from 'vite';

/**
 * Chỉ khi chạy dev: index.html và landing.css dùng đường dẫn tuyệt đối /landing/... (đúng với bản build và worker),
 * nhưng Vite dev gắn thêm base nên trình duyệt xin /landing/landing/.... Gộp lại để ảnh, font, early.js tải được.
 * Đồng thời nhận rồi bỏ sự kiện đếm /e như worker làm ở bản deploy (FR-LAND-07).
 */
function landingDevPaths(): Plugin {
  return {
    name: 'finweave-landing-dev-paths',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.startsWith('/landing/landing/')) req.url = req.url.slice('/landing'.length);
        if (req.url === '/e' && req.method === 'POST') { req.resume(); res.statusCode = 204; res.end(); return; }
        next();
      });
    },
  };
}

export default defineConfig({
  root: 'landing',
  base: '/landing/',
  publicDir: 'public',
  plugins: [landingDevPaths()],
  build: {
    target: 'es2022',
    outDir: '../dist/landing',
    emptyOutDir: true,
    assetsInlineLimit: 0,
  },
});
