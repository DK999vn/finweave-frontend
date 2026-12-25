// Gọi Gemini theo chuỗi model của model-manifest với Circuit Breaker 3 trạng thái và retry nhanh khi lỗi tạm thời.
// Lý do (đo trên production 01/12/2026): model chính trả 503 quá tải, model thứ hai treo tới hết giờ,
// chỉ bản lite trả lời; còn Google Search grounding trả 429 hết hạn mức trên mọi model.
import { getModelChain, type ModelTask } from './model-manifest.ts';
import { currentTurnSignal } from './openrouter-bridge.ts';

/** 'chat': trò chuyện và gọi tool. 'search': có google_search, hạn mức tính riêng với 'chat'. */
export type GeminiCallKind = 'chat' | 'search';
export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

interface CircuitEntry {
  state: CircuitState;
  failures: number;
  openUntil: number;
  halfOpenInFlight: boolean;
}

const GEMINI_URL = (model: string) =>
  `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
const COOLDOWN_MS = 10 * 60_000;
const QUOTA_COOLDOWN_MS = 30 * 60_000;
const FAILURE_THRESHOLD = 2;
const RETRYABLE_HTTP = new Set([502, 503, 504]);

// Khóa theo `${kind}:${model}`: Search hết hạn mức không được chặn trò chuyện trên cùng model.
const circuits = new Map<string, CircuitEntry>();
const lastGood = new Map<string, string>();

export function resetGeminiChainState(): void {
  circuits.clear();
  lastGood.clear();
}

export function getGeminiCircuitStates(now = Date.now()): Array<{
  key: string;
  state: CircuitState;
  failures: number;
  openUntilIso: string | null;
}> {
  const out: Array<{ key: string; state: CircuitState; failures: number; openUntilIso: string | null }> = [];
  for (const [key, entry] of circuits.entries()) {
    const effectiveState: CircuitState =
      entry.state === 'OPEN' && entry.openUntil <= now ? 'HALF_OPEN' : entry.state;
    out.push({
      key,
      state: effectiveState,
      failures: entry.failures,
      openUntilIso: entry.openUntil > now ? new Date(entry.openUntil).toISOString() : null,
    });
  }
  return out;
}

// Lượt thăm dò HALF_OPEN treo quá lâu (tiến trình bị ngắt giữa chừng) thì coi như đã xong để không khóa vĩnh viễn.
const HALF_OPEN_PROBE_STALE_MS = 60_000;

/** Chỉ đọc: model này có được thử không. Không đổi trạng thái, vì vòng lặp có thể dừng trước khi tới lượt model này. */
function canAttempt(key: string, now: number): boolean {
  const entry = circuits.get(key);
  if (!entry || entry.state === 'CLOSED') return true;
  if (entry.state === 'OPEN') return entry.openUntil <= now;
  // HALF_OPEN: chỉ cho phép 1 lượt thăm dò tại một thời điểm.
  return !entry.halfOpenInFlight || now - entry.openUntil > HALF_OPEN_PROBE_STALE_MS;
}

/** Gọi ngay trước khi gửi yêu cầu: OPEN đã hết hạn chuyển sang HALF_OPEN và đánh dấu đang thăm dò. */
function beginAttempt(key: string, now: number): void {
  const entry = circuits.get(key);
  if (!entry || entry.state === 'CLOSED') return;
  entry.state = 'HALF_OPEN';
  entry.halfOpenInFlight = true;
  entry.openUntil = now; // mốc bắt đầu thăm dò, dùng để phát hiện lượt treo
}

function recordSuccess(key: string, scope: string, model: string): void {
  circuits.set(key, { state: 'CLOSED', failures: 0, openUntil: 0, halfOpenInFlight: false });
  lastGood.set(scope, model);
}

function recordFailure(key: string, status: number | null, now: number): void {
  const prev = circuits.get(key) ?? { state: 'CLOSED' as CircuitState, failures: 0, openUntil: 0, halfOpenInFlight: false };
  const isQuota = status === 429;
  const failures = prev.failures + 1;
  const shouldOpen = isQuota || prev.state === 'HALF_OPEN' || failures >= FAILURE_THRESHOLD;
  circuits.set(key, {
    state: shouldOpen ? 'OPEN' : 'CLOSED',
    failures,
    openUntil: shouldOpen ? now + (isQuota ? QUOTA_COOLDOWN_MS : COOLDOWN_MS) : 0,
    halfOpenInFlight: false,
  });
}

const jitterDelay = (baseMs: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, baseMs + Math.floor(Math.random() * 180)));

/** Trả về phản hồi OK đầu tiên theo thứ tự: model chạy được gần nhất, rồi theo manifest; null nếu tất cả lỗi. */
export async function postGeminiChat(opts: {
  key: string;
  kind: GeminiCallKind;
  task?: ModelTask;
  modelOverride?: string;
  fetcher?: typeof fetch;
  body: (isFallback: boolean, model: string) => unknown;
  attemptTimeoutMs: number;
  deadline: number;
}): Promise<{ res: Response; model: string } | null> {
  const task: ModelTask = opts.task ?? 'chat';
  const chain = opts.modelOverride ? [opts.modelOverride] : getModelChain(task);
  // Chỉ ghi nhớ trạng thái khi gọi mạng thật; fetcher giả trong test không làm bẩn trạng thái dùng chung.
  const live = !opts.fetcher || opts.fetcher === globalThis.fetch;
  const now = Date.now();
  const stateScope = `${opts.kind}:${task}`;
  const usable = live ? chain.filter((m) => canAttempt(`${opts.kind}:${m}`, now)) : [...chain];
  if (!usable.length && opts.kind === 'search') return null; // Search đang hết hạn mức: bỏ qua ngay, không bắt người dùng chờ.
  const order = usable.length ? usable : [...chain];
  const preferred = live ? lastGood.get(stateScope) : undefined;
  if (preferred && order.includes(preferred)) {
    order.splice(order.indexOf(preferred), 1);
    order.unshift(preferred);
  }
  const doFetch = opts.fetcher ?? fetch;
  const stopped = currentTurnSignal();
  for (let idx = 0; idx < order.length; idx++) {
    if (stopped?.aborted) return null;
    const model = order[idx];
    const circuitKey = `${opts.kind}:${model}`;
    const remainingMs = opts.deadline - Date.now();
    if (remainingMs < 1500) break;
    const perAttemptCap = idx < order.length - 1 ? Math.min(opts.attemptTimeoutMs, 4500) : opts.attemptTimeoutMs;
    const payload = JSON.stringify(opts.body(model !== chain[0], model));
    const maxAttempts = live && opts.kind === 'chat' && remainingMs > 4000 ? 2 : 1;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const rem = opts.deadline - Date.now();
      if (rem < 1200) break;
      if (live && attempt === 0) beginAttempt(circuitKey, Date.now());
      try {
        const res = await doFetch(GEMINI_URL(model), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': opts.key },
          body: payload,
          signal: stopped ? AbortSignal.any([stopped, AbortSignal.timeout(Math.min(perAttemptCap, rem))]) : AbortSignal.timeout(Math.min(perAttemptCap, rem)),
        });
        if (res.ok) {
          if (live) recordSuccess(circuitKey, stateScope, model);
          return { res, model };
        }
        if (live && RETRYABLE_HTTP.has(res.status) && attempt + 1 < maxAttempts && opts.deadline - Date.now() > 2500) {
          await jitterDelay(240);
          continue;
        }
        if (live) recordFailure(circuitKey, res.status, Date.now());
        break;
      } catch {
        if (stopped?.aborted) return null; // Người dùng dừng, không phải model hỏng.
        if (live) recordFailure(circuitKey, null, Date.now());
        break;
      }
    }
  }
  return null;
}
