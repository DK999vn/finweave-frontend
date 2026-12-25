// Hạn mức lượt dùng AI theo tài khoản và nhật ký từng lượt (16/12/2026).
//
// - Mỗi tài khoản được FW_AI_DAILY_LIMIT lượt mỗi ngày và FW_AI_WEEKLY_LIMIT lượt mỗi tuần.
//   Ngày tính từ 00:00 giờ Việt Nam (+07:00); tuần bắt đầu 00:00 thứ Hai.
// - Hết lượt thì trả QUOTA_EXCEEDED (429), kèm giờ mở lại bằng tiếng Việt.
// - Email trong FW_AI_UNLIMITED_EMAILS (tài khoản admin dùng để thử) không bị giới hạn, nhưng vẫn ghi nhật ký.
// - Mọi lượt đều ghi một dòng vào fw_auth.ai_usage, kể cả lượt bị chặn. Sau khi trả lời xong, dòng đó được
//   cập nhật số lần gọi model và số token (đo bằng withAiCallMeter trong openrouter-bridge.ts).
import { ApiError } from './errors.ts';
import { token } from './crypto.ts';
import type { Pool } from 'pg';
import { unitOfWork, type Tx } from './uow.ts';
import { newAiCallMeter, withAiCallMeter, type AiCallMeter } from './openrouter-bridge.ts';

export const DEFAULT_AI_DAILY_LIMIT = 15;
export const DEFAULT_AI_WEEKLY_LIMIT = 60;

const VN_OFFSET_MS = 7 * 3600_000;
const DAY_MS = 86_400_000;

export interface AiQuotaPolicy {
  daily: number;
  weekly: number;
  unlimitedEmails: ReadonlySet<string>;
}

function readLimit(raw: string | undefined, fallback: number): number {
  const n = Number(raw?.trim());
  return Number.isInteger(n) && n >= 0 && n <= 100_000 ? n : fallback;
}

export function aiQuotaPolicy(env: NodeJS.ProcessEnv = process.env): AiQuotaPolicy {
  const unlimitedEmails = new Set(
    String(env.FW_AI_UNLIMITED_EMAILS ?? '')
      .split(/[,;\s]+/)
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.includes('@')),
  );
  return {
    daily: readLimit(env.FW_AI_DAILY_LIMIT, DEFAULT_AI_DAILY_LIMIT),
    weekly: readLimit(env.FW_AI_WEEKLY_LIMIT, DEFAULT_AI_WEEKLY_LIMIT),
    unlimitedEmails,
  };
}

/** Mốc đầu ngày, đầu tuần (thứ Hai) theo giờ Việt Nam, và mốc mở lại kế tiếp. Đơn vị: mili giây UTC. */
export function vnQuotaWindows(nowMs: number) {
  const local = nowMs + VN_OFFSET_MS;
  const dayStartLocal = Math.floor(local / DAY_MS) * DAY_MS;
  const weekday = (new Date(dayStartLocal).getUTCDay() + 6) % 7; // thứ Hai = 0
  const weekStartLocal = dayStartLocal - weekday * DAY_MS;
  return {
    dayStart: dayStartLocal - VN_OFFSET_MS,
    nextDay: dayStartLocal + DAY_MS - VN_OFFSET_MS,
    weekStart: weekStartLocal - VN_OFFSET_MS,
    nextWeek: weekStartLocal + 7 * DAY_MS - VN_OFFSET_MS,
  };
}

const WEEKDAY_VI = ['Chủ nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy'];

/** "00:00 thứ Năm 17/12/2026" theo giờ Việt Nam. */
export function formatVnResetTime(ms: number): string {
  const d = new Date(ms + VN_OFFSET_MS);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} ${WEEKDAY_VI[d.getUTCDay()]} ${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

export interface AiQuotaDecision {
  usageId: string;
  allowed: boolean;
  unlimited: boolean;
  usedToday: number;
  usedThisWeek: number;
  /** Có khi bị chặn: lỗi trả cho người dùng. */
  error?: ApiError;
}

/** Quyết định thuần (không đụng CSDL), để test riêng được. */
export function decideAiQuota(
  policy: AiQuotaPolicy,
  input: { email: string; usedToday: number; usedThisWeek: number; nowMs: number },
): { allowed: boolean; unlimited: boolean; error?: ApiError } {
  if (policy.unlimitedEmails.has(input.email.trim().toLowerCase())) return { allowed: true, unlimited: true };
  const w = vnQuotaWindows(input.nowMs);
  let resetAt: number | null = null;
  let message = '';
  if (input.usedThisWeek >= policy.weekly) {
    resetAt = w.nextWeek;
    message = `Bạn đã dùng hết ${policy.weekly} lượt hỏi Trợ lý AI của tuần này. Lượt mới mở lại lúc ${formatVnResetTime(resetAt)}.`;
  } else if (input.usedToday >= policy.daily) {
    resetAt = w.nextDay;
    message = `Bạn đã dùng hết ${policy.daily} lượt hỏi Trợ lý AI hôm nay. Lượt mới mở lại lúc ${formatVnResetTime(resetAt)}.`;
  }
  if (resetAt === null) return { allowed: true, unlimited: false };
  const error = new ApiError('QUOTA_EXCEEDED', 429);
  error.message = `${message} Bạn vẫn ghi giao dịch và xem sổ như bình thường.`;
  // Hợp đồng lỗi cho tối đa 86.400 giây; giờ mở lại chính xác nằm trong câu thông báo.
  error.retryAfterSeconds = Math.min(86_400, Math.max(1, Math.ceil((resetAt - input.nowMs) / 1000)));
  return { allowed: false, unlimited: false, error };
}

/**
 * Giữ một lượt cho tài khoản và ghi nhật ký. Gọi trong một giao dịch ngắn riêng.
 * Không ném lỗi bên trong giao dịch, để dòng "blocked" vẫn được lưu; người gọi ném `decision.error` sau khi giao dịch xong.
 */
export async function reserveAiTurn(
  tx: Tx,
  input: { subjectId: string; email: string; endpoint: string; policy?: AiQuotaPolicy },
): Promise<AiQuotaDecision> {
  const policy = input.policy ?? aiQuotaPolicy();
  await tx.lock('ai-quota:' + input.subjectId); // hai yêu cầu cùng lúc không cùng lọt qua khi chỉ còn 1 lượt
  const nowMs = await tx.now();
  const w = vnQuotaWindows(nowMs);
  const counts = await tx.one(
    `SELECT count(*) FILTER (WHERE created_at >= $2)::int AS day, count(*)::int AS week
       FROM fw_auth.ai_usage
      WHERE subject_id = $1 AND outcome = 'counted' AND created_at >= $3`,
    [input.subjectId, new Date(w.dayStart).toISOString(), new Date(w.weekStart).toISOString()],
  );
  const usedToday = Number(counts?.day ?? 0);
  const usedThisWeek = Number(counts?.week ?? 0);
  const decision = decideAiQuota(policy, { email: input.email, usedToday, usedThisWeek, nowMs });
  const usageId = 'aiu_' + token().slice(0, 22);
  const outcome = decision.unlimited ? 'unlimited' : decision.allowed ? 'counted' : 'blocked';
  await tx.one(
    `INSERT INTO fw_auth.ai_usage(id, subject_id, endpoint, outcome, created_at) VALUES($1, $2, $3, $4, to_timestamp($5 / 1000.0)) RETURNING id`,
    [usageId, input.subjectId, input.endpoint.slice(0, 80), outcome, nowMs],
  );
  return {
    usageId,
    ...decision,
    usedToday: usedToday + (outcome === 'counted' ? 1 : 0),
    usedThisWeek: usedThisWeek + (outcome === 'counted' ? 1 : 0),
  };
}

/** Ghi số lần gọi model và token của lượt vừa xong. Lỗi ở đây không được làm hỏng câu trả lời: người gọi bắt lỗi. */
export async function finishAiTurn(tx: Tx, usageId: string, meter: AiCallMeter): Promise<void> {
  await tx.one(
    `UPDATE fw_auth.ai_usage
        SET finished_at = clock_timestamp(), model_calls = $2, failed_calls = $3,
            prompt_tokens = $4, completion_tokens = $5, models = $6, cost_usd = $7
      WHERE id = $1 RETURNING id`,
    [usageId, meter.calls, meter.failedCalls, meter.promptTokens, meter.completionTokens, [...meter.models].join(',').slice(0, 300) || null, meter.costUsd.toFixed(6)],
  );
}

/**
 * Chạy một lượt AI có hạn mức: giữ lượt trong một giao dịch ngắn riêng (không giữ kết nối CSDL khi chờ model),
 * chạy câu hỏi với bộ đếm lời gọi model, rồi ghi số lần gọi, token và chi phí vào nhật ký.
 * Hết lượt thì ném QUOTA_EXCEEDED sau khi dòng "blocked" đã được lưu.
 */
export async function runAiTurnWithQuota<T>(
  pool: Pool,
  endpoint: string,
  actorOf: (tx: Tx) => Promise<{ id: string; email?: string | null }>,
  work: () => Promise<T>,
  /** Người dùng bấm Dừng: các lời gọi model đang chạy bị ngắt, không gọi thêm. */
  signal?: AbortSignal,
): Promise<T> {
  const decision = await unitOfWork(pool, async (tx) => {
    const actor = await actorOf(tx);
    return reserveAiTurn(tx, { subjectId: actor.id, email: actor.email ?? '', endpoint });
  });
  if (decision.error) throw decision.error;
  const meter = newAiCallMeter(signal);
  try {
    return await withAiCallMeter(meter, work);
  } finally {
    await unitOfWork(pool, (tx) => finishAiTurn(tx, decision.usageId, meter)).catch(() => {
      console.error(JSON.stringify({ safeCode: 'AI_USAGE_FINISH_FAILED' }));
    });
  }
}
