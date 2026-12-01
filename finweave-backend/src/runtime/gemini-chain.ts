// Gọi Gemini theo chuỗi model 'chat' của model-manifest (model chính rồi tới các model dự phòng).
// Lý do (đo trên production 01/12/2026): model chính trả 503 quá tải, model thứ hai treo tới hết giờ,
// chỉ bản lite trả lời; còn Google Search grounding trả 429 hết hạn mức trên mọi model.
import { getModelChain } from './model-manifest.ts';

/** 'chat': trò chuyện và gọi tool. 'search': có google_search, hạn mức tính riêng với 'chat'. */
export type GeminiCallKind = 'chat' | 'search';

const GEMINI_URL = (model: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
const COOLDOWN_MS = 10 * 60_000;
const QUOTA_COOLDOWN_MS = 30 * 60_000;
// Khóa theo `${kind}:${model}`: Search hết hạn mức không được chặn trò chuyện trên cùng model.
const cooldownUntil = new Map<string, number>();
const lastGood = new Map<GeminiCallKind, string>();

export function resetGeminiChainState(): void {
  cooldownUntil.clear();
  lastGood.clear();
}

/** Trả về phản hồi OK đầu tiên theo thứ tự: model chạy được gần nhất, rồi theo manifest; null nếu tất cả lỗi. */
export async function postGeminiChat(opts: {
  key: string;
  kind: GeminiCallKind;
  fetcher?: typeof fetch;
  body: (isFallback: boolean) => unknown;
  attemptTimeoutMs: number;
  deadline: number;
}): Promise<{ res: Response; model: string } | null> {
  const chain = getModelChain('chat');
  // Chỉ ghi nhớ trạng thái khi gọi mạng thật; fetcher giả trong test không làm bẩn trạng thái dùng chung.
  const live = !opts.fetcher || opts.fetcher === globalThis.fetch;
  const now = Date.now();
  const usable = live ? chain.filter((m) => (cooldownUntil.get(`${opts.kind}:${m}`) ?? 0) <= now) : [...chain];
  if (!usable.length && opts.kind === 'search') return null; // Search đang hết hạn mức: bỏ qua ngay, không bắt người dùng chờ.
  const order = usable.length ? usable : [...chain];
  const preferred = live ? lastGood.get(opts.kind) : undefined;
  if (preferred && order.includes(preferred)) {
    order.splice(order.indexOf(preferred), 1);
    order.unshift(preferred);
  }
  for (const model of order) {
    const remainingMs = opts.deadline - Date.now();
    if (remainingMs < 1500) break;
    try {
      const res = await (opts.fetcher ?? fetch)(GEMINI_URL(model), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': opts.key },
        body: JSON.stringify(opts.body(model !== chain[0])),
        signal: AbortSignal.timeout(Math.min(opts.attemptTimeoutMs, remainingMs)),
      });
      if (res.ok) {
        if (live) {
          cooldownUntil.delete(`${opts.kind}:${model}`);
          lastGood.set(opts.kind, model);
        }
        return { res, model };
      }
      if (live) cooldownUntil.set(`${opts.kind}:${model}`, Date.now() + (res.status === 429 ? QUOTA_COOLDOWN_MS : COOLDOWN_MS));
    } catch {
      // Hết giờ hoặc lỗi mạng: model treo cũng tạm bỏ qua, thử model kế tiếp trong thời gian còn lại.
      if (live) cooldownUntil.set(`${opts.kind}:${model}`, Date.now() + COOLDOWN_MS);
    }
  }
  return null;
}
