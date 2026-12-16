// S8 · Landing và trang công khai (L-B1..L-B4). L-B5 (nút Đăng nhập ở 360/390 px) nằm ở bản Playwright giao-dien.prod-bug.spec.ts.
// Tài liệu: docs/planning/sua-loi-production/S8-landing-trang-cong-khai.md
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { read, walk, WEB } from './ui-scan';

const html = read('finweave-web/landing/index.html');
const links = [...html.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g)].map(m => ({ href: m[1], text: m[2].trim() }));
const footer = html.slice(html.indexOf('<footer'), html.indexOf('</footer>'));
const footerLinks = [...footer.matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g)].map(m => ({ href: m[1], text: m[2].trim() }));
const byText = (re: RegExp) => footerLinks.find(l => re.test(l.text));
const IN_APP = /^\/(auth|me|dashboard|app)(\/|$)/;

describe('[S8] Chân trang landing (FR-LAND phần 8)', () => {
  it('[S8][gác] chân trang có đủ 3 liên kết: chính sách, điều khoản, liên hệ bảo mật', () => {
    expect(byText(/quyền riêng tư/i)).toBeTruthy();
    expect(byText(/điều khoản/i)).toBeTruthy();
    expect(byText(/bảo mật/i)).toBeTruthy();
  });
  it('[S8][L-B1] "Điều khoản sử dụng" mở trang điều khoản thật, không phải trang đăng nhập', () => {
    const l = byText(/điều khoản/i)!;
    expect(l.href, `Liên kết trỏ "${l.href}"`).not.toMatch(IN_APP);
  });
  it('[S8][L-B3] "Chính sách quyền riêng tư" đọc được khi chưa đăng nhập (không trỏ vào trang trong app)', () => {
    const l = byText(/quyền riêng tư/i)!;
    expect(l.href, `Liên kết trỏ "${l.href}" — trang trong app, khách bị đẩy sang Đăng nhập`).not.toMatch(IN_APP);
  });
  it('[S8][L-B2] địa chỉ liên hệ bảo mật không đặt trên *.pages.dev (tên miền không nhận thư)', () => {
    const l = byText(/bảo mật/i)!;
    expect(l.href).not.toMatch(/^mailto:[^@]+@[^?]*\.pages\.dev/i);
  });
  it('[S8][L-B1][L-B3] trang công khai mà chân trang trỏ tới có tồn tại trong mã nguồn', () => {
    const targets = [byText(/điều khoản/i)!, byText(/quyền riêng tư/i)!].map(l => l.href).filter(h => h.startsWith('/') && !IN_APP.test(h));
    const publicDirs = [join(WEB, 'landing'), join(WEB, 'landing', 'public'), join(WEB, 'public')];
    for (const h of targets) {
      const slug = h.replace(/^\//, '').replace(/\/$/, '');
      const found = publicDirs.some(d => existsSync(join(d, slug + '.html')) || existsSync(join(d, slug, 'index.html')));
      expect(found, `Không thấy trang tĩnh cho "${h}"`).toBe(true);
    }
    expect(targets.length, 'Chưa có trang công khai nào cho chính sách/điều khoản').toBe(2);
  });
});

describe('[S8][L-B4] Service worker và trang offline (FR-LAND-08)', () => {
  const scripts = walk(join(WEB, 'landing'), ['.ts', '.js']).map(f => readFileSync(f, 'utf8')).join('\n') + html;
  it('[S8][L-B4] landing đăng ký service worker', () => {
    expect(scripts, 'Không có navigator.serviceWorker.register trong landing').toMatch(/serviceWorker\.register\(/);
  });
  it('[S8][L-B4] có trang offline với nút "Thử lại"', () => {
    const candidates = [...walk(join(WEB, 'landing'), ['.html']), ...walk(join(WEB, 'public'), ['.html'])].filter(f => /offline/i.test(f));
    const ok = candidates.some(f => /Thử lại/.test(readFileSync(f, 'utf8')));
    expect(ok, `Không có trang offline có nút "Thử lại" (tìm thấy: ${candidates.join(', ') || 'không có file offline nào'})`).toBe(true);
  });
});

describe('[S8][gác] Landing không có cụm cấm của glossary §9', () => {
  const BANNED = ['lãi chắc chắn', 'đảm bảo sinh lời', 'không rủi ro', 'vay ngay', 'mua ngay kẻo lỡ', 'chốt đơn', 'chính xác 100%'];
  for (const b of BANNED) {
    it(`[S8][gác] không có "${b}"`, () => {
      expect(html.toLowerCase().includes(b)).toBe(false);
    });
  }
  it('[S8][gác] mọi liên kết nội bộ của landing là đường dẫn tuyệt đối', () => {
    const bad = links.filter(l => !/^(\/|#|https?:|mailto:)/.test(l.href));
    expect(bad).toEqual([]);
  });
});
