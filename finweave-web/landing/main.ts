// Landing FinWeave (FR-LAND-01, 03, 04, 06, 07). TypeScript thuần, không import gì của app, không đọc localStorage hay IndexedDB.
// Tắt JavaScript thì trang vẫn đủ nội dung và 4 lối sang app (FR-LAND-08).
import { initLandingAnimations } from './animations';
import { initDemoPhone } from './demo-phone';

type InstallPrompt = Event & { prompt(): Promise<void>; userChoice?: Promise<unknown> };
declare global { interface Window { __fwInstallPrompt?: InstallPrompt } }

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;

// FR-LAND-07: đếm lượt xem và lượt bấm, không cookie, không định danh, không gửi bên thứ ba.
function track(name: string, cta?: string) {
  try {
    void fetch('/e', {
      method: 'POST',
      credentials: 'omit',
      keepalive: true,
      headers: { 'Content-Type': 'text/plain' },
      body: JSON.stringify({ e: name, cta }),
    }).catch(() => {});
  } catch { /* đo đếm không được thì bỏ qua */ }
}

// FR-LAND-01 mục 2: vừa đăng xuất thì báo một dòng rồi xóa tham số khỏi URL.
const params = new URLSearchParams(location.search);
if (params.get('signed_out') === '1') {
  $('signed-out')?.removeAttribute('hidden');
  params.delete('signed_out');
  const rest = params.toString();
  history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
}

// FR-LAND-01 mục 4: trình duyệt trong app không cài được, không dùng được micro → hướng dẫn mở bằng trình duyệt.
const ua = navigator.userAgent;
if (/Zalo|FBAN|FBAV|FB_IAB|Messenger|Instagram|TikTok|musical_ly|BytedanceWebview|Line\//i.test(ua)) {
  $('inapp-bar')?.removeAttribute('hidden');
  $('copy-link')?.addEventListener('click', async () => {
    const status = $('copy-status');
    try {
      await navigator.clipboard.writeText(location.origin + '/');
      if (status) status.textContent = 'Đã sao chép link.';
    } catch {
      if (status) status.textContent = 'Không sao chép được, hãy giữ ngón tay trên thanh địa chỉ để chép.';
    }
  });
}

// FR-LAND-06: nút cài theo từng trình duyệt; đã cài thì ẩn.
const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isIos = /iPhone|iPad|iPod/.test(ua);
const installBtn = $('install-btn'), iosBtn = $('install-ios'), iosSteps = $('ios-steps'), note = $('install-note');
function showInstall() {
  if (standalone || !window.__fwInstallPrompt || !installBtn) return;
  installBtn.removeAttribute('hidden');
  note?.setAttribute('hidden', '');
}
if (!standalone) {
  if (isIos) {
    iosBtn?.removeAttribute('hidden');
    iosBtn?.addEventListener('click', () => {
      const open = iosSteps?.hasAttribute('hidden');
      if (open) iosSteps?.removeAttribute('hidden'); else iosSteps?.setAttribute('hidden', '');
      iosBtn.setAttribute('aria-expanded', String(Boolean(open)));
    });
  } else {
    note?.removeAttribute('hidden');
    showInstall();
    window.addEventListener('fw-install-ready', showInstall);
    installBtn?.addEventListener('click', async () => {
      const prompt = window.__fwInstallPrompt;
      if (!prompt) return;
      await prompt.prompt();
      window.__fwInstallPrompt = undefined;
      installBtn.setAttribute('hidden', '');
    });
  }
}

// Lượt xem và lượt bấm từng lời kêu gọi.
track('view');
document.querySelectorAll<HTMLElement>('[data-cta]').forEach((el) => {
  el.addEventListener('click', () => track('cta', el.dataset.cta));
});

// FR-LAND-03: Hiệu ứng cuộn + màn hình giả lập thao tác.
const isLite = initLandingAnimations();
initDemoPhone(isLite);

// FR-LAND-08: Đăng ký Service Worker phục vụ trang offline.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

export {};
