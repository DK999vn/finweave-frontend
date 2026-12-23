// Backend chạy trên Render Free: 15 phút không có request thì ngủ, dậy lại mất khoảng 30–60 giây (đo 23/12/2026: 32,7 giây).
// Trong lúc dậy, Render có thể giữ request hoặc trả ngay 429/502/503 không có header phiên bản của FinWeave. Gửi thẳng
// đăng ký/đăng nhập vào lúc đó thì hết 20 giây chờ hoặc báo "Chưa kết nối được máy chủ". Vì vậy gọi /health (không chạm
// CSDL, không đổi dữ liệu) tới khi đúng backend FinWeave trả lời rồi mới gửi yêu cầu thật.
import { ApiError } from './api-error';

/** Mới có phản hồi trong khoảng này thì coi là máy chủ còn thức (Render ngủ sau 15 phút). */
export const AWAKE_FOR_MS = 10 * 60_000;
/** Tổng thời gian chờ máy chủ dậy trước khi báo lỗi. */
export const WAKE_BUDGET_MS = 90_000;
const PROBE_TIMEOUT_MS = 45_000;
const RETRY_DELAY_MS = 3_000;

export const SERVER_WAKING_MESSAGE = 'Máy chủ đang khởi động, thường mất 30–60 giây. Bạn cứ giữ nguyên trang này, thông tin đã nhập không bị mất.';
export const SERVER_UNREACHABLE_MESSAGE = 'Chưa kết nối được máy chủ FinWeave sau 90 giây. Thông tin bạn nhập vẫn được giữ, hãy bấm lại sau ít phút.';

let lastAliveAt = 0;
let waking: Promise<void> | null = null;

/** Gọi khi nhận được phản hồi thật từ backend FinWeave. */
export function markServerAlive(now = Date.now()): void {
  lastAliveAt = now;
}

export function serverLikelyAwake(now = Date.now()): boolean {
  return lastAliveAt > 0 && now - lastAliveAt < AWAKE_FOR_MS;
}

async function probe(timeoutMs: number): Promise<boolean> {
  try {
    const base = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/$/, '');
    const response = await fetch(`${base}/health`, { cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) });
    // Trang chờ của Render hay index.html cũng có thể trả 200: chỉ tin khi có header của backend FinWeave.
    return response.ok && response.headers.get('X-FW-Contract-Revision') !== null;
  } catch {
    return false;
  }
}

async function wake(): Promise<void> {
  const deadline = Date.now() + WAKE_BUDGET_MS;
  for (;;) {
    if (await probe(Math.min(PROBE_TIMEOUT_MS, Math.max(1, deadline - Date.now())))) {
      markServerAlive();
      return;
    }
    if (Date.now() + RETRY_DELAY_MS >= deadline) throw new ApiError(SERVER_UNREACHABLE_MESSAGE, 'SERVICE_UNAVAILABLE', 503, true);
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  }
}

/** Chờ tới khi máy chủ thức. Đang thức thì trả về ngay; nhiều nơi gọi cùng lúc thì dùng chung một lượt chờ. */
export function ensureServerAwake(): Promise<void> {
  if (serverLikelyAwake()) return Promise.resolve();
  waking ??= wake().finally(() => {
    waking = null;
  });
  return waking;
}

/** Đánh thức sớm khi vừa mở màn (người dùng còn đang nhập). Lỗi thì bỏ qua: lúc gửi sẽ chờ và báo. */
export function warmUpServer(): void {
  void ensureServerAwake().catch(() => undefined);
}

/** Lỗi do máy chủ chưa sẵn sàng hoặc mất mạng, không phải do phiên hay dữ liệu sai. */
export function isServerUnavailable(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return code === 'SERVICE_UNAVAILABLE' || code === 'TIMEOUT' || code === 'OFFLINE' || code === 'OUTCOME_UNKNOWN';
}

/** Chỉ dùng trong test. */
export function resetServerWakeup(): void {
  lastAliveAt = 0;
  waking = null;
}
