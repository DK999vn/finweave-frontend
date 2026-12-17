// FR-LAND-01, 04 trên localhost: Vite dev làm đúng việc của Pages worker (infra/cloudflare/pages.ts) ở bản deploy.
// "/" là landing khi chưa đăng nhập; có cookie phiên thì 302 sang /dashboard. Chỉ áp dụng khi chạy dev; bản deploy do worker làm.
// Landing có Vite root riêng (vite.landing.config.ts, base /landing/): ở đây phục vụ thẳng landing/index.html qua bộ biến đổi
// HTML của Vite (main.ts, landing.css chạy như mã nguồn) và file tĩnh trong landing/public dưới đường /landing/.
import type { Plugin } from 'vite';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';

/** Giống hasSessionCookie ở pages.ts: chỉ xem có cookie phiên hay không, không đọc giá trị. */
const SESSION_COOKIE = /(?:^|;\s*)(?:__Host-fw_session|fw_test_session)=./;
const TYPES: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.html': 'text/html; charset=utf-8',
};
const LANDING_PATHS = new Set(['/', '/landing', '/landing/', '/landing/index.html']);
const PUBLIC_LEGAL_FILES: Record<string, string> = {
  '/chinh-sach': 'chinh-sach.html',
  '/chinh-sach/': 'chinh-sach.html',
  '/dieu-khoan': 'dieu-khoan.html',
  '/dieu-khoan/': 'dieu-khoan.html',
};

export function landingDevPlugin(): Plugin {
  return {
    name: 'finweave-landing-dev',
    apply: 'serve',
    configureServer(server) {
      const landingDir = resolve(server.config.root, 'landing');
      const publicDir = resolve(landingDir, 'public');
      const appPublicDir = resolve(server.config.root, 'public');
      server.middlewares.use((req, res, next) => {
        // Vite dev gắn base vào đường dẫn đã có /landing/ (cả trong CSS url()); gộp lại trước khi xử lý.
        if (req.url?.startsWith('/landing/landing/')) req.url = req.url.slice('/landing'.length);
        const path = new URL(req.url ?? '/', 'http://localhost').pathname;
        // FR-LAND-07: bản deploy ghi log ẩn danh lượt xem, lượt bấm; ở máy dev chỉ nhận rồi bỏ.
        if (path === '/e' && req.method === 'POST') { req.resume(); res.statusCode = 204; res.end(); return; }
        const legalFile = PUBLIC_LEGAL_FILES[path];
        if (legalFile && (req.method === 'GET' || req.method === 'HEAD')) {
          const target = resolve(appPublicDir, legalFile);
          if (existsSync(target)) {
            res.statusCode = 200; res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
            res.end(req.method === 'HEAD' ? undefined : readFileSync(target)); return;
          }
        }
        if (LANDING_PATHS.has(path) && (req.method === 'GET' || req.method === 'HEAD')) {
          if (path === '/' && SESSION_COOKIE.test(String(req.headers.cookie ?? ''))) {
            res.statusCode = 302; res.setHeader('Location', '/dashboard'); res.setHeader('Cache-Control', 'private, no-store'); res.end(); return;
          }
          // Landing được phục vụ ngay ở "/", nên đường dẫn tương đối ./main.ts, ./landing.css phải đổi thành /landing/...
          const source = readFileSync(resolve(landingDir, 'index.html'), 'utf8').replace(/(src|href)="\.\//g, (_m, attr: string) => attr + '="/landing/');
          server.transformIndexHtml('/landing/index.html', source, req.originalUrl).then(transformed => {
            // Vite dev gắn thêm /landing/ trước đường dẫn tuyệt đối vốn đã có /landing/ (vd. /landing/early.js → /landing/landing/early.js).
            // Bản build thì đúng; ở đây gộp lại để file trong landing/public tải được.
            const html = transformed.replace(/\/landing\/landing\//g, '/landing/');
            res.statusCode = 200; res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
            res.end(req.method === 'HEAD' ? undefined : html);
          }, next);
          return;
        }
        if (path.startsWith('/landing/')) {
          const file = resolve(publicDir, '.' + decodeURIComponent(path.slice('/landing'.length)));
          if (file.startsWith(publicDir + sep) && existsSync(file) && statSync(file).isFile() && TYPES[extname(file)]) {
            res.statusCode = 200; res.setHeader('Content-Type', TYPES[extname(file)]!); res.setHeader('Cache-Control', 'no-store');
            res.end(req.method === 'HEAD' ? undefined : readFileSync(file)); return;
          }
        }
        next();
      });
    },
  };
}
