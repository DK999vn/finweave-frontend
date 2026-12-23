/**
 * Worker `finweave-keepwarm`: giữ backend user trên Render Free không ngủ (Render ngủ sau 15 phút không có request).
 * Cron trên Cloudflare: mỗi 10 phút. Bản trước tự ngừng từ 12/12/2026 nên từ hôm đó đăng ký, đăng nhập hay lỗi.
 *
 * Chỉ ping 06:00–24:00 giờ Việt Nam và chỉ service user: Render Free cho 750 giờ/tháng cho cả tài khoản, hết là mọi
 * service bị dừng tới tháng sau. 18 giờ × 31 ngày ≈ 558 giờ, chừa khoảng 190 giờ cho service ops và lúc nửa đêm.
 * Ngoài khung giờ này web tự chờ máy chủ dậy (finweave-web/src/services/server-wakeup.ts).
 */
const TARGET = 'https://finweave.pages.dev/health';
const FIRST_HOUR_VN = 6;

export function shouldPing(date) {
  return (date.getUTCHours() + 7) % 24 >= FIRST_HOUR_VN;
}

export default {
  async scheduled(event) {
    if (!shouldPing(new Date(event.scheduledTime))) return;
    try {
      const response = await fetch(TARGET, { signal: AbortSignal.timeout(75_000) });
      const ok = response.ok && response.headers.has('X-FW-Contract-Revision');
      console.log(JSON.stringify({ event: 'keepwarm', status: response.status, ok }));
    } catch (error) {
      console.error(JSON.stringify({ event: 'keepwarm', ok: false, error: String(error) }));
    }
  },
  async fetch() {
    return new Response('finweave-keepwarm');
  },
};
