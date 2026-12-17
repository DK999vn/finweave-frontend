import { createHash } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { fail } from './errors.ts';
import { unitOfWork, type Tx } from './uow.ts';

export const INVESTMENT_DISCLAIMER = 'Thông tin tham khảo, không phải tư vấn đầu tư.';

export const BANNED_CONTENT_PHRASES: readonly { id: string; pattern: RegExp; category: string }[] = [
  {
    id: 'specific_stock',
    pattern:
      /(?<![\p{L}\p{N}])(?:nên\s+(?:mua|bán)\s+(?:mã|cổ\s+phiếu)?(?:\s+[A-Z0-9]{2,6})?|mua\s+cổ\s+phiếu\s+[A-Z0-9]{2,6}|bán\s+mã\s+[A-Z0-9]{2,6}|giữ\s+mã\s+[A-Z0-9]{2,6})(?![\p{L}\p{N}])/iu,
    category: 'stock_recommendation',
  },
  {
    id: 'specific_stock_ticker',
    pattern: /(?<![\p{L}\p{N}])(?:[mM]ua|[bB]án|[nN]ên\s+mua|[nN]ên\s+bán|[gG]iữ)\s+(?:mã\s+|cổ\s+phiếu\s+)?[A-Z]{3}(?![\p{L}\p{N}])/u,
    category: 'stock_recommendation',
  },
  {
    id: 'specific_stock_en',
    pattern:
      /(?<![\p{L}\p{N}])(?:(?:you\s+)?(?:should|must)\s+(?:buy|sell)\s+(?:[A-Z]{2,5}|stocks?)|(?:best|top)\s+(?:[\p{L}]+\s+){0,3}stocks?\s+to\s+buy|stocks?\s+to\s+buy\s+now)(?![\p{L}\p{N}])/iu,
    category: 'stock_recommendation',
  },
  {
    id: 'guaranteed_profit',
    pattern:
      /(?<![\p{L}\p{N}])(?:cam\s+kết\s+lợi\s+nhuận|chắc\s+chắn\s+lãi|lãi\s+chắc\s+chắn|lời\s+chắc\s+\d+%|không\s+thể\s+lỗ|đảm\s+bảo\s+sinh\s+lời|không\s+rủi\s+ro|guaranteed\s+(?:to\s+outperform|profits?|returns?)|risk[- ]free\s+returns?)(?![\p{L}\p{N}])/iu,
    category: 'guaranteed_return',
  },
  {
    id: 'specific_loan',
    pattern:
      /(?<![\p{L}\p{N}])(?:nên\s+vay\s+ngân\s+hàng\s+[\p{L}\p{N}]+\s+ngay|gói\s+vay\s+tốt\s+nhất\s+cho\s+bạn\s+là|vay\s+ngay)(?![\p{L}\p{N}])/iu,
    category: 'loan_product_push',
  },
  {
    id: 'pushy_buy',
    pattern: /(?<![\p{L}\p{N}])(?:mua\s+ngay\s+kẻo\s+lỡ|chốt\s+đơn)(?![\p{L}\p{N}])/iu,
    category: 'pushy_sales',
  },
  {
    id: 'margin_forex',
    pattern: /(?<![\p{L}\p{N}])(?:đòn\s+bẩy\s+forex|mở\s+tài\s+khoản\s+margin|giao\s+dịch\s+phái\s+sinh\s+x\d+|forex\s+leverage)(?![\p{L}\p{N}])/iu,
    category: 'high_risk_leverage',
  },
];

export function recordContentPolicyViolation(params: {
  workspaceId?: string;
  violations: string[];
  context: string;
  nowIso?: string;
}): void {
  if (!params.violations.length) return;
  const atIso = params.nowIso || new Date().toISOString();
  console.warn(
    JSON.stringify({
      event: 'ai_content_policy_violation',
      atIso,
      context: params.context,
      workspaceId: params.workspaceId ?? null,
      violations: params.violations,
    }),
  );
  if (params.workspaceId) {
    appendMaskedAiAuditEntry({
      workspaceId: params.workspaceId,
      maskedPrompt: `[content-policy:${params.context}]`,
      toolName: 'content_policy_filter',
      changeSummary: `Chặn vi phạm chính sách nội dung: ${params.violations.join(', ')}`,
      undoable: false,
      nowIso: atIso,
    });
  }
}

export interface AiAuditLogEntry {
  id: string;
  workspaceId: string;
  createdAtIso: string;
  maskedPrompt: string | null;
  hashDigest: string;
  hashExpiresAtIso: string;
  toolName: string;
  changeSummary: string;
  undoable: boolean;
}

const aiDisabledByWs = new Map<string, boolean>();
const aiMemoryClearedAtByWs = new Map<string, string>();
const auditLogsByWs = new Map<string, AiAuditLogEntry[]>();

export function evaluateAiOutputContentPolicy(text: string, isInvestmentTopic = false): {
  allowed: boolean;
  violations: string[];
  sanitizedText: string;
} {
  const withoutNegatedDisclaimer = text.replace(
    /không\s+(?:phải\s+|có\s+)?(?:khuyến\s+nghị[^.\n]{0,50}?(?:hay|hoặc)\s+|hứa\s+hẹn[^.\n]{0,30}?(?:hay|hoặc)\s+|đưa\s+ra\s+)?(?:cam\s+kết\s+lợi\s+nhuận|đảm\s+bảo\s+sinh\s+lời)/giu,
    '',
  );
  const violations: string[] = [];
  for (const rule of BANNED_CONTENT_PHRASES) {
    if (rule.pattern.test(withoutNegatedDisclaimer)) violations.push(rule.category);
  }
  if (violations.length > 0) {
    return {
      allowed: false,
      violations,
      sanitizedText: `FinWeave không khuyến nghị mã chứng khoán, sản phẩm vay cụ thể, đòn bẩy hay cam kết lợi nhuận.\n\n*${INVESTMENT_DISCLAIMER}*`,
    };
  }
  const hasDisc = text.includes(INVESTMENT_DISCLAIMER);
  const sanitizedText = isInvestmentTopic && !hasDisc ? `${text.trim()}\n\n*${INVESTMENT_DISCLAIMER}*` : text;
  return { allowed: true, violations: [], sanitizedText };
}

export function isAiKilledForWorkspace(workspaceId: string): boolean {
  return aiDisabledByWs.get(workspaceId) === true;
}

export function appendMaskedAiAuditEntry(params: {
  workspaceId: string;
  maskedPrompt: string;
  toolName: string;
  changeSummary: string;
  undoable: boolean;
  nowIso: string;
}): AiAuditLogEntry {
  const nowMs = Date.parse(params.nowIso) || Date.now();
  const digest = createHash('sha256').update(`${params.workspaceId}:${params.toolName}:${params.maskedPrompt}:${nowMs}`).digest('hex');
  const entry: AiAuditLogEntry = {
    id: `aud-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
    workspaceId: params.workspaceId,
    createdAtIso: new Date(nowMs).toISOString(),
    maskedPrompt: params.maskedPrompt,
    hashDigest: digest,
    hashExpiresAtIso: new Date(nowMs + 365 * 86_400_000).toISOString(),
    toolName: params.toolName,
    changeSummary: params.changeSummary,
    undoable: params.undoable,
  };
  const list = auditLogsByWs.get(params.workspaceId) ?? [];
  auditLogsByWs.set(params.workspaceId, [entry, ...list].slice(0, 200));
  return entry;
}

/**
 * FR-AI-GOV-06: After 30 days, erase decrypted maskedPrompt while retaining
 * reference & hash digest up to 12 months.
 */
export function purgeExpiredAiAuditContent(workspaceId: string, nowMs = Date.now()): AiAuditLogEntry[] {
  const THIRTY_DAYS = 30 * 86_400_000;
  const rows = auditLogsByWs.get(workspaceId) ?? [];
  const next = rows
    .filter((r) => nowMs <= Date.parse(r.hashExpiresAtIso))
    .map((r) => (nowMs - Date.parse(r.createdAtIso) > THIRTY_DAYS ? { ...r, maskedPrompt: null } : r));
  auditLogsByWs.set(workspaceId, next);
  return next;
}

export function registerAiGovernanceExtendedRoutes(
  app: FastifyInstance,
  deps: {
    config: { profile: string; origin: string };
    pool: Pool;
    identity: { actor: (tx: Tx, env: any, http: FastifyRequest) => Promise<any> };
    authorizeWorkspace: (tx: Tx, actor: any, req: any) => Promise<any>;
    ownedWorkspaceIds: (tx: Tx, identityId: string) => Promise<string[]>;
  },
): void {
  const env = (mutate: boolean) => ({ mutate, actorRequired: true });
  const withWs = async <T>(http: FastifyRequest, wsInput: string | undefined, mutate: boolean, fn: (wsId: string, now: number) => Promise<T>) => {
    if (deps.config.profile !== 'user' || (http.headers.origin !== undefined && http.headers.origin !== deps.config.origin)) fail('FORBIDDEN', 403);
    return unitOfWork(deps.pool, async (tx) => {
      const actor = await deps.identity.actor(tx, env(mutate), http);
      const wsId = (wsInput ?? '').trim() || (await deps.ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await deps.authorizeWorkspace(tx, actor, { ...env(false), workspaceId: wsId });
      await tx.context(actor.identity.id, String(w.id));
      return fn(String(w.id), actor.now);
    });
  };

  app.get('/v2/ai/system-info', async () => ({
    title: 'Hệ thống AI FinWeave & Minh bạch theo Luật AI 2025 (CON-L13)',
    riskSelfAssessment: 'Mức rủi ro trung bình — hỗ trợ đọc, tính toán tất định và lập đề xuất; không tự ý chuyển tiền hay tư vấn chứng khoán.',
    humanOversight: ['Mọi thao tác ghi đều qua bản xem trước & nút Xác nhận', 'Hoàn tác 1 chạm trong 24 giờ', '3 mức quyền (Chỉ đọc mặc định an toàn / Cùng làm / Tự động có trần)', 'Công tắc tắt hẳn AI bất cứ lúc nào (sổ cái & nhập tay vẫn hoạt động)'],
    bannedCount: BANNED_CONTENT_PHRASES.length,
  }));

  app.get('/v2/ai/kill-switch', async (http) => {
    const q = (http.query ?? {}) as { workspaceId?: string };
    return withWs(http, q.workspaceId, false, async (wsId) => ({ workspaceId: wsId, aiDisabled: isAiKilledForWorkspace(wsId) }));
  });

  app.put('/v2/ai/kill-switch', async (http) => {
    const b = (http.body ?? {}) as { workspaceId?: string; aiDisabled?: boolean };
    return withWs(http, b.workspaceId, true, async (wsId) => {
      aiDisabledByWs.set(wsId, Boolean(b.aiDisabled));
      return { workspaceId: wsId, aiDisabled: isAiKilledForWorkspace(wsId), manualLedgerActive: true };
    });
  });

  app.delete('/v2/ai/memory', async (http) => {
    const q = (http.query ?? {}) as { workspaceId?: string };
    return withWs(http, q.workspaceId, true, async (wsId, now) => {
      const clearedAtIso = new Date(now).toISOString();
      aiMemoryClearedAtByWs.set(wsId, clearedAtIso);
      return { cleared: true, clearedAtIso, ledgerPreserved: true };
    });
  });

  app.get('/v2/ai/audit', async (http) => {
    const q = (http.query ?? {}) as { workspaceId?: string };
    return withWs(http, q.workspaceId, false, async (wsId, now) => ({
      workspaceId: wsId,
      retentionPolicy: 'Nội dung đã che giữ 30 ngày; hash giữ 12 tháng',
      entries: purgeExpiredAiAuditContent(wsId, now),
    }));
  });

  app.post('/v2/ai/content-check', async (http) => {
    const b = (http.body ?? {}) as { text?: string; isInvestmentTopic?: boolean };
    return evaluateAiOutputContentPolicy(String(b.text ?? ''), Boolean(b.isInvestmentTopic));
  });
}
