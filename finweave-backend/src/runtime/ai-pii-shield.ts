import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { getWorkspaceConsents, updateDataConsents, type ConsentPurpose } from './data-governance.ts';
import { fail } from './errors.ts';
import { unitOfWork, type Tx } from './uow.ts';

export const BRAND_MERCHANT_ALLOWLIST = new Set([
  'highlands coffee', 'phuc long', 'grab', 'be', 'xanh sm', 'shopee', 'lazada', 'tiki', 'winmart', 'vinmart',
  'circle k', 'gs25', 'netflix', 'spotify', 'bach hoa xanh', 'the gioi di dong', 'fpt shop', 'cellphones',
  'viettel', 'vnpt', 'evn', 'momo', 'zalopay', 'tpbank', 'vietcombank', 'techcombank', 'mbbank', 'acb', 'agribank', 'bidv',
]);

export type AiPermissionMode = 'read_only' | 'co_pilot' | 'auto_envelope';
export type PurposeKey = 'ai_memory' | 'vector_index' | 'voice_recording' | 'ocr_receipts' | 'personalized_advice';

export interface WorkspaceAiTierState {
  mode: AiPermissionMode;
  maxPerTxVnd: number;
  maxDailyVnd: number;
  dailyUsedVnd: number;
  dailyDate: string;
  expiryOption: '24h' | '7d' | '30d';
  expiresAtIso: string | null;
  securityLockedUntilIso: string | null;
}

const tierByWs = new Map<string, WorkspaceAiTierState>();
const purposesByWs = new Map<string, Record<PurposeKey, boolean>>();

function luhnValid(digits: string): boolean {
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

function fold(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

export function scrubStructuredAndPersonPii(
  input: string,
  opts: { extraNames?: string[]; needsRealAmounts?: boolean } = {},
): { redactedText: string; redactedCount: number; redactedTypes: string[] } {
  let out = String(input ?? '');
  let count = 0;
  const types = new Set<string>();

  // 1. Payment cards validated with Luhn
  out = out.replace(/\b(?:\d[ -]*?){13,19}\b/g, (m) => {
    const d = m.replace(/\D/g, '');
    if (luhnValid(d)) {
      count++;
      types.add('card_number');
      return '[CARD_REDACTED]';
    }
    return m;
  });

  // 2. Emails
  out = out.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, () => {
    count++;
    types.add('email');
    return '[EMAIL_REDACTED]';
  });

  // 3. VN phones (+84 or 03/05/07/08/09)
  out = out.replace(/(?:\+84|0)(?:3|5|7|8|9)\d{8}\b|\b0\d{2,3}[-.\s]?\d{3}[-.\s]?\d{4}\b/g, () => {
    count++;
    types.add('phone');
    return '[PHONE_REDACTED]';
  });

  // 4. CCCD (12 digits) & bank account numbers (8-16 digits preceded by STK / tai khoan)
  out = out.replace(/\b(?:stk|số\s*tài\s*khoản|tài\s*khoản)\s*[:#]?\s*\d{6,16}\b/giu, (m) => {
    count++;
    types.add('bank_account');
    return m.replace(/\d{6,16}/, '[BANK_ACCT_REDACTED]');
  });
  out = out.replace(/\b\d{12}\b/g, () => {
    count++;
    types.add('cccd');
    return '[CCCD_REDACTED]';
  });

  // 5. Explicit user names + common Vietnamese full names excluding allowlisted brands
  for (const name of opts.extraNames ?? []) {
    const clean = name?.trim();
    if (clean && clean.length >= 2 && !BRAND_MERCHANT_ALLOWLIST.has(fold(clean))) {
      const esc = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const next = out.replace(new RegExp(esc, 'giu'), '[PERSON_REDACTED]');
      if (next !== out) {
        count++;
        types.add('person_name');
        out = next;
      }
    }
  }
  out = out.replace(/\b[A-ZÀ-Ỹ][a-zà-ỹ]+\s+[A-ZÀ-Ỹ][a-zà-ỹ]+(?:\s+[A-ZÀ-Ỹ][a-zà-ỹ]+){1,2}\b/gu, (m) => {
    if (BRAND_MERCHANT_ALLOWLIST.has(fold(m))) return m;
    count++;
    types.add('person_name');
    return '[PERSON_REDACTED]';
  });

  // 6. Amounts replaced only when tool explicitly declares needsRealAmounts: false
  if (opts.needsRealAmounts === false) {
    out = out.replace(/\b\d{1,3}(?:[.,]\d{3})+\s*(?:₫|đ|vnd)?\b|\b\d+(?:[.,]\d+)?\s*(?:k|tr|triệu|tỷ)\b/giu, () => {
      count++;
      types.add('amount_placeholder');
      return '[AMOUNT_PLACEHOLDER]';
    });
  }

  return { redactedText: out, redactedCount: count, redactedTypes: [...types] };
}

export function getEffectiveAiTierState(workspaceId: string, nowIso: string): WorkspaceAiTierState {
  const cur = tierByWs.get(workspaceId) ?? {
    mode: 'co_pilot',
    maxPerTxVnd: 500_000,
    maxDailyVnd: 2_000_000,
    dailyUsedVnd: 0,
    dailyDate: nowIso.slice(0, 10),
    expiryOption: '7d',
    expiresAtIso: null,
    securityLockedUntilIso: null,
  };
  if (cur.mode === 'auto_envelope' && cur.expiresAtIso && Date.parse(nowIso) > Date.parse(cur.expiresAtIso)) {
    cur.mode = 'co_pilot';
    cur.expiresAtIso = null;
    tierByWs.set(workspaceId, cur);
  }
  return cur;
}

export function consentsToPurposeMap(consents: readonly string[]): Record<PurposeKey | 'transaction_analysis' | 'analytics_per_user', boolean> {
  const hasMemory = consents.includes('ai_memory') || consents.includes('semantic_memory_rag');
  return {
    transaction_analysis: consents.includes('transaction_analysis'),
    ai_memory: hasMemory,
    vector_index: hasMemory,
    voice_recording: consents.includes('voice_recording'),
    ocr_receipts: consents.includes('ocr_receipts'),
    personalized_advice: consents.includes('personalized_advice'),
    analytics_per_user: consents.includes('analytics_per_user'),
  };
}

export function registerAiPiiShieldRoutes(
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
  const withWs = async <T>(http: FastifyRequest, wsInput: string | undefined, mutate: boolean, fn: (wsId: string, actor: any, tx: Tx) => Promise<T>) => {
    if (deps.config.profile !== 'user' || (http.headers.origin !== undefined && http.headers.origin !== deps.config.origin)) fail('FORBIDDEN', 403);
    return unitOfWork(deps.pool, async (tx) => {
      const actor = await deps.identity.actor(tx, env(mutate), http);
      const wsId = (wsInput ?? '').trim() || (await deps.ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await deps.authorizeWorkspace(tx, actor, { ...env(false), workspaceId: wsId });
      await tx.context(actor.identity.id, String(w.id));
      return fn(String(w.id), actor, tx);
    });
  };

  app.post('/v2/ai/pii-preview', async (http) => {
    const b = (http.body ?? {}) as { text?: string; needsRealAmounts?: boolean; extraNames?: string[] };
    return scrubStructuredAndPersonPii(String(b.text ?? ''), { needsRealAmounts: b.needsRealAmounts, extraNames: b.extraNames });
  });

  app.get('/v2/privacy/ai-tier-policy', async (http) => {
    const q = (http.query ?? {}) as { workspaceId?: string };
    return withWs(http, q.workspaceId, false, async (wsId, actor, tx) => ({
      tier: getEffectiveAiTierState(wsId, new Date(actor.now).toISOString()),
      purposes: consentsToPurposeMap(await getWorkspaceConsents(tx, wsId)),
    }));
  });

  app.put('/v2/privacy/ai-tier-policy', async (http, res) => {
    const b = (http.body ?? {}) as { workspaceId?: string; mode?: AiPermissionMode; stepUpConfirmed?: boolean; maxPerTxVnd?: number; maxDailyVnd?: number; expiryOption?: '24h' | '7d' | '30d' };
    return withWs(http, b.workspaceId, true, async (wsId, actor) => {
      const nowIso = new Date(actor.now).toISOString();
      const cur = getEffectiveAiTierState(wsId, nowIso);
      const nextMode = b.mode ?? cur.mode;
      if (nextMode === 'auto_envelope') {
        if (cur.securityLockedUntilIso && Date.parse(nowIso) < Date.parse(cur.securityLockedUntilIso)) {
          return res.code(403).send({ updated: false, code: 'SECURITY_LOCK_ACTIVE_24H', message: 'Không thể bật Tự động trong thời gian khóa bảo mật 24 giờ.' });
        }
        if (!b.stepUpConfirmed) {
          return res.code(403).send({ updated: false, code: 'STEP_UP_REQUIRED', message: 'Bật mức Tự động trong hạn mức yêu cầu xác thực lại.' });
        }
      }
      const opt = b.expiryOption ?? cur.expiryOption;
      const ttlMs = opt === '24h' ? 86_400_000 : opt === '30d' ? 30 * 86_400_000 : 7 * 86_400_000;
      const next: WorkspaceAiTierState = {
        ...cur,
        mode: nextMode,
        maxPerTxVnd: b.maxPerTxVnd ? Math.min(5_000_000, Math.max(50_000, Math.round(b.maxPerTxVnd))) : cur.maxPerTxVnd,
        maxDailyVnd: b.maxDailyVnd ? Math.min(20_000_000, Math.max(100_000, Math.round(b.maxDailyVnd))) : cur.maxDailyVnd,
        expiryOption: opt,
        expiresAtIso: nextMode === 'auto_envelope' ? new Date(actor.now + ttlMs).toISOString() : null,
      };
      tierByWs.set(wsId, next);
      return next;
    });
  });

  app.post('/v2/privacy/ai-tier/revoke', async (http) => {
    const b = (http.body ?? {}) as { workspaceId?: string };
    return withWs(http, b.workspaceId, true, async (wsId, actor) => {
      const cur = getEffectiveAiTierState(wsId, new Date(actor.now).toISOString());
      const next: WorkspaceAiTierState = { ...cur, mode: 'read_only', expiresAtIso: null };
      tierByWs.set(wsId, next);
      return { revoked: true, tier: next };
    });
  });

  app.get('/v2/privacy/purposes', async (http) => {
    const q = (http.query ?? {}) as { workspaceId?: string };
    return withWs(http, q.workspaceId, false, async (wsId, _actor, tx) =>
      consentsToPurposeMap(await getWorkspaceConsents(tx, wsId)),
    );
  });

  app.put('/v2/privacy/purposes', async (http) => {
    const b = (http.body ?? {}) as { workspaceId?: string; purpose?: string; granted?: boolean };
    return withWs(http, b.workspaceId, true, async (wsId, actor, tx) => {
      const cur = await getWorkspaceConsents(tx, wsId);
      const purposeKey = String(b.purpose ?? '').trim();
      const targetKeys: ConsentPurpose[] =
        purposeKey === 'ai_memory' || purposeKey === 'vector_index' || purposeKey === 'semantic_memory_rag'
          ? ['ai_memory', 'semantic_memory_rag']
          : purposeKey === 'transaction_analysis' ||
              purposeKey === 'ocr_receipts' ||
              purposeKey === 'voice_recording' ||
              purposeKey === 'personalized_advice' ||
              purposeKey === 'analytics_per_user'
            ? [purposeKey as ConsentPurpose]
            : [];
      const filtered = cur.filter((p) => !targetKeys.includes(p));
      const next = b.granted ? [...filtered, ...targetKeys] : filtered;
      if (targetKeys.length > 0) {
        await updateDataConsents(tx, wsId, actor.identity.id, next);
      }
      return consentsToPurposeMap(await getWorkspaceConsents(tx, wsId));
    });
  });
}
