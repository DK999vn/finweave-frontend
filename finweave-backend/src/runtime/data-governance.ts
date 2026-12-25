import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { vnMonth, getAgentWallet, saveAgentWallet, type AgentWalletConfig } from './agent-wallet.ts';
import { token } from './crypto.ts';
import {
  DEFAULT_MERCHANT_ALIASES,
  detectOutlierAndQualityIssues,
  type HygieneEventInput,
  type HygieneScanResult,
  type MerchantAliasRule,
} from './data-hygiene.ts';
import { safeSubquery, type Tx } from './uow.ts';

export const DEFAULT_CONSENT_VERSION = 'nd-356-2025-v1';

export type AiPermissionTier = 'read_only' | 'co_pilot' | 'auto_envelope';
export type ConsentPurpose =
  | 'transaction_analysis'
  | 'ocr_receipts'
  | 'semantic_memory_rag'
  | 'ai_memory'
  | 'price_watch_alerts'
  | 'personalized_advice'
  | 'voice_recording'
  | 'analytics_per_user'
  | 'source_sms'
  | 'source_email'
  | 'source_ocr'
  | 'source_webhook'
  // CON-V03, FR-AUTH-01: xác nhận đủ 18 tuổi, lưu cùng bản ghi đồng ý (kèm phiên bản chính sách và thời điểm).
  | 'age_18_plus';

export const AGE_ATTESTATION: ConsentPurpose = 'age_18_plus';
const ALL_CONSENT_PURPOSES = new Set<ConsentPurpose>([
  'transaction_analysis', 'ocr_receipts', 'semantic_memory_rag', 'ai_memory', 'price_watch_alerts',
  'personalized_advice', 'voice_recording', 'analytics_per_user', 'source_sms', 'source_email', 'source_ocr', 'source_webhook', 'age_18_plus',
]);

export interface AuditTrailEntry {
  id: string;
  actorId: string;
  actionType: string;
  summary: string;
  piiRedactedCount: number;
  createdAt: string;
  undoneAt?: string | null;
}

export interface DataGovernanceOverview {
  workspaceId: string;
  securityAndPrivacy: {
    encryptionInTransit: string;
    encryptionAtRest: string;
    rowLevelSecurity: boolean;
    piiRedactionGate: boolean;
    decree13Compliance: boolean;
    consentVersion: string;
    encryptionKeyConfigured: boolean;
    encryption: {
      algorithm: 'AES-256-GCM';
      fieldLevelActive: boolean;
      rlsActive: boolean;
      piiMaskingActive: boolean;
    };
    totalPiiRedacted: number;
    consents: ConsentPurpose[];
    consentUpdatedAt: string | null;
  };
  lineageAndAudit: {
    totalEvents: number;
    bySource: Array<{ source: string; count: number; totalVnd: number }>;
    auditTrail: AuditTrailEntry[];
  };
  dataQuality: {
    hygiene: HygieneScanResult;
    merchantAliases: MerchantAliasRule[];
  };
  userControl: {
    aiPermissionTier: AiPermissionTier;
    aiPermissionExpiresAt: string | null;
    agentWallet: AgentWalletConfig;
    memoryChunkCount: number;
  };
}

export interface ExportDataBundle {
  jsonBundle: Record<string, unknown>;
  csvTransactions: string;
}

// CON-L02, FR-PRIV-02, FR-AI-GOV-04: mặc định chưa đồng ý. Chưa có bản ghi đồng ý thì coi như chưa đồng ý mục đích nào.
const DEFAULT_CONSENTS: ConsentPurpose[] = [];

const MEM_CONSENTS = new Map<string, { purposes: ConsentPurpose[]; updatedAt: string }>();
const MEM_PERMISSIONS = new Map<string, { tier: AiPermissionTier; expiresAt: string | null }>();
const MEM_AUDIT = new Map<string, AuditTrailEntry[]>();

function pushMemAudit(workspaceId: string, actorId: string, actionType: string, summary: string, piiRedactedCount = 0) {
  const list = MEM_AUDIT.get(workspaceId) ?? [];
  list.unshift({
    id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    actorId,
    actionType,
    summary,
    piiRedactedCount,
    createdAt: new Date().toISOString(),
    undoneAt: null,
  });
  MEM_AUDIT.set(workspaceId, list.slice(0, 50));
}

function mapFactsEventsToHygiene(factsPayload: any): {
  events: HygieneEventInput[];
  monthlyIncomeVnd: number;
  bySource: Array<{ source: string; count: number; totalVnd: number }>;
} {
  const events: HygieneEventInput[] = [];
  const srcMap = new Map<string, { source: string; count: number; totalVnd: number }>();
  const incomeByMonth = new Map<string, number>();

  for (const raw of factsPayload?.events ?? []) {
    const p = raw.payload ?? raw;
    if ((p.posting ?? 'posted') !== 'posted' || p.reversalOf) continue;
    const amt = Math.round(Number(p.amount?.value ?? p.amount ?? 0));
    const kind = String(p.kind ?? 'expense');
    const date = String(p.date ?? '');
    if (kind === 'income' && date.length >= 7) {
      const m = date.slice(0, 7);
      incomeByMonth.set(m, (incomeByMonth.get(m) ?? 0) + amt);
    }
    events.push({
      id: String(raw.id),
      date,
      kind,
      amountVnd: amt,
      category: String(p.category ?? 'Chưa phân loại'),
      description: String(p.description ?? ''),
      accountId: String(p.accountId ?? ''),
      posting: String(p.posting ?? 'posted'),
      reference: p.reference ? String(p.reference) : undefined,
    });
    const src = String(p.source || (String(p.accountId).includes('wallet') ? 'Ví MoMo' : 'Sổ cái thủ công'));
    const cur = srcMap.get(src) ?? { source: src, count: 0, totalVnd: 0 };
    cur.count += 1;
    cur.totalVnd += amt;
    srcMap.set(src, cur);
  }

  const monthlyIncomeVnd = incomeByMonth.size > 0 ? Math.max(...incomeByMonth.values()) : 0;

  return {
    events,
    monthlyIncomeVnd,
    bySource: [...srcMap.values()].sort((a, b) => b.count - a.count),
  };
}

function resolveAes256Key(keyOverride?: string): Buffer {
  const raw = String(keyOverride ?? process.env.FW_DATA_ENCRYPTION_KEY ?? '').trim();
  if (!raw) throw new Error('FW_DATA_ENCRYPTION_KEY_MISSING');
  if (/^[0-9a-f]{64}$/i.test(raw)) return Buffer.from(raw, 'hex');
  return createHash('sha256').update(raw, 'utf8').digest();
}

// P0-03 (G-02): fail closed. Chỉ ngoài production mới được ghi bản rõ khi chưa có khóa;
// production thiếu khóa thì ném lỗi (loadConfig đã chặn khởi động, đây là lớp thứ hai).
export function sealAuditSummary(plaintext: string, workspaceId: string): string {
  if (!process.env.FW_DATA_ENCRYPTION_KEY?.trim() && process.env.FW_MODE !== 'production') return plaintext;
  return encryptSensitiveField(plaintext, workspaceId);
}

/**
 * Application-level AES-256-GCM envelope encryption using FW_DATA_ENCRYPTION_KEY.
 */
export function encryptSensitiveField(plaintext: string, aad: string, keyOverride?: string): string {
  const key = resolveAes256Key(keyOverride);
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce, { authTagLength: 16 });
  cipher.setAAD(Buffer.from(aad, 'utf8'));
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return `aes256gcm:${Buffer.concat([nonce, cipher.getAuthTag(), encrypted]).toString('base64url')}`;
}

export function decryptSensitiveField(ciphertext: string, aad: string, keyOverride?: string): string {
  const clean = String(ciphertext ?? '');
  if (!clean.startsWith('aes256gcm:')) return clean;
  const key = resolveAes256Key(keyOverride);
  const buf = Buffer.from(clean.slice('aes256gcm:'.length), 'base64url');
  if (buf.length < 29) throw new Error('CIPHERTEXT_CORRUPTED');
  const decipher = createDecipheriv('aes-256-gcm', key, buf.subarray(0, 12), { authTagLength: 16 });
  decipher.setAAD(Buffer.from(aad, 'utf8'));
  decipher.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([decipher.update(buf.subarray(28)), decipher.final()]).toString('utf8');
}

export async function isReadOnlyAiPermission(tx: Tx | null, workspaceId: string): Promise<boolean> {
  if (tx) {
    return safeSubquery(
      tx,
      'gov_readonly',
      async () => {
        const row = await tx.one(
          `SELECT ai_permission_tier, ai_permission_expires_at
           FROM fw_commerce.user_finance_profile WHERE workspace_id = $1`,
          [workspaceId],
        );
        // FR-AI-GOV-03: chỉ "Chỉ đọc" mới chặn đề xuất ghi; mức Tự động hết hạn thì về Cùng làm (xem effectiveAiTier).
        return Boolean(row) && row!.ai_permission_tier === 'read_only';
      },
      false,
    );
  }
  return MEM_PERMISSIONS.get(workspaceId)?.tier === 'read_only';
}

/** FR-AI-GOV-03: mức đang có hiệu lực. Tự động quá hạn thì về Cùng làm; Chỉ đọc và Cùng làm không có hạn. */
export function effectiveAiTier(tier: AiPermissionTier, expiresAt: string | null, nowMs = Date.now()): AiPermissionTier {
  if (tier === 'auto_envelope' && expiresAt && Date.parse(expiresAt) <= nowMs) return 'co_pilot';
  return tier;
}

/** FR-AI-GOV-03: thời hạn của mức Tự động chỉ nhận 1 ngày (24 giờ), 7 ngày (mặc định) hoặc 30 ngày. */
export const AUTO_TIER_DAYS = [1, 7, 30] as const;

export async function getWorkspaceConsents(tx: Tx | null, workspaceId: string): Promise<ConsentPurpose[]> {
  if (tx) {
    return safeSubquery(
      tx,
      'gov_get_consents',
      async () => {
        const cRow = await tx.one(
          `SELECT purposes, revoked_at FROM fw_ai.user_data_consents
           WHERE workspace_id = $1 ORDER BY granted_at DESC LIMIT 1`,
          [workspaceId],
        );
        if (!cRow || cRow.revoked_at || !Array.isArray(cRow.purposes)) return [];
        return [...new Set(cRow.purposes)].filter((p): p is ConsentPurpose => ALL_CONSENT_PURPOSES.has(p as ConsentPurpose));
      },
      [],
    );
  }
  return [...(MEM_CONSENTS.get(workspaceId)?.purposes ?? [])];
}

export async function hasConsentPurpose(
  tx: Tx | null,
  workspaceId: string,
  purpose: ConsentPurpose,
): Promise<boolean> {
  if (tx) {
    return safeSubquery(
      tx,
      'gov_consent_check',
      async () => {
        const cRow = await tx.one(
          `SELECT purposes, revoked_at FROM fw_ai.user_data_consents
           WHERE workspace_id = $1 ORDER BY granted_at DESC LIMIT 1`,
          [workspaceId],
        );
        if (!cRow) return false; // chưa có bản ghi đồng ý = chưa đồng ý (CON-L02)
        if (cRow.revoked_at) return false;
        const purposes = Array.isArray(cRow.purposes) ? cRow.purposes : [];
        // Backwards compatibility: if older consent row didn't store source_* keys yet, default source_* to true
        if (purpose.startsWith('source_') && !purposes.some((p: unknown) => String(p).startsWith('source_'))) {
          return true;
        }
        if (purpose === 'ai_memory' || purpose === 'semantic_memory_rag') {
          return purposes.includes('ai_memory') || purposes.includes('semantic_memory_rag');
        }
        return purposes.includes(purpose);
      },
      false, // fail closed: a failed consent lookup never authorises processing
    );
  }
  const mem = MEM_CONSENTS.get(workspaceId);
  if (!mem) return false;
  if (purpose === 'ai_memory' || purpose === 'semantic_memory_rag') {
    return mem.purposes.includes('ai_memory') || mem.purposes.includes('semantic_memory_rag');
  }
  return mem.purposes.includes(purpose);
}

export async function getGovernanceOverview(
  tx: Tx | null,
  workspaceId: string,
  factsPayload: any,
  curMonth = vnMonth(),
): Promise<DataGovernanceOverview> {
  const mapped = mapFactsEventsToHygiene(factsPayload);
  let learnedAliases: MerchantAliasRule[] = [];
  let consents: ConsentPurpose[] = [...(MEM_CONSENTS.get(workspaceId)?.purposes ?? DEFAULT_CONSENTS)];
  let consentVersion = DEFAULT_CONSENT_VERSION;
  let consentUpdatedAt: string | null = MEM_CONSENTS.get(workspaceId)?.updatedAt ?? null;
  let auditTrail: AuditTrailEntry[] = [...(MEM_AUDIT.get(workspaceId) ?? [])];
  let aiPermissionTier: AiPermissionTier = MEM_PERMISSIONS.get(workspaceId)?.tier ?? 'co_pilot';
  let aiPermissionExpiresAt: string | null = MEM_PERMISSIONS.get(workspaceId)?.expiresAt ?? null;
  let memoryChunkCount = 0;

  if (tx) {
    learnedAliases = await safeSubquery(
      tx,
      'gov_aliases',
      async () => {
        const aliasRows = (
          await tx.query<{
            id: string;
            raw_pattern: string;
            canonical_name: string;
            default_category: string | null;
            need_tier: 'needs' | 'wants' | 'unexpected' | null;
            learned_from_user: boolean;
          }>(
            `SELECT id, raw_pattern, canonical_name, default_category, need_tier, learned_from_user
             FROM fw_commerce.merchant_aliases WHERE workspace_id = $1 ORDER BY updated_at DESC LIMIT 50`,
            [workspaceId],
          )
        ).rows;
        return aliasRows.map((r) => ({
          id: r.id,
          rawPattern: r.raw_pattern,
          canonicalName: r.canonical_name,
          defaultCategory: r.default_category ?? undefined,
          needTier: r.need_tier ?? undefined,
          learnedFromUser: r.learned_from_user,
        }));
      },
      [],
    );

    await safeSubquery(
      tx,
      'gov_consents',
      async () => {
        const cRow = await tx.one(
          `SELECT consent_version, purposes, granted_at, revoked_at FROM fw_ai.user_data_consents
           WHERE workspace_id = $1 ORDER BY granted_at DESC LIMIT 1`,
          [workspaceId],
        );
        if (cRow) {
          consentVersion = String(cRow.consent_version || DEFAULT_CONSENT_VERSION);
          consents = cRow.revoked_at ? [] : Array.isArray(cRow.purposes) ? cRow.purposes : [];
          consentUpdatedAt = cRow.revoked_at ? String(cRow.revoked_at) : String(cRow.granted_at);
        }
      },
      undefined,
    );

    await safeSubquery(
      tx,
      'gov_profile',
      async () => {
        const pRow = await tx.one(
          `SELECT ai_permission_tier, ai_permission_expires_at FROM fw_commerce.user_finance_profile WHERE workspace_id = $1`,
          [workspaceId],
        );
        if (pRow) {
          aiPermissionExpiresAt = pRow.ai_permission_expires_at ? String(pRow.ai_permission_expires_at) : null;
          aiPermissionTier = effectiveAiTier(pRow.ai_permission_tier as AiPermissionTier, aiPermissionExpiresAt);
          if (aiPermissionTier !== pRow.ai_permission_tier) aiPermissionExpiresAt = null;
        }
      },
      undefined,
    );

    auditTrail = await safeSubquery(
      tx,
      'gov_audit',
      async () => {
        const audRows = (
          await tx.query<{
            id: string;
            actor_id: string;
            action_type: string;
            summary: string;
            pii_redacted_count: number;
            created_at: string;
            undone_at: string | null;
          }>(
            `SELECT id, actor_id, action_type, summary, pii_redacted_count, created_at, undone_at
             FROM fw_ai.ai_audit_trail WHERE workspace_id = $1 ORDER BY created_at DESC LIMIT 25`,
            [workspaceId],
          )
        ).rows;
        return audRows.map((r) => {
          let decodedSummary = r.summary;
          if (decodedSummary.startsWith('aes256gcm:')) {
            try {
              decodedSummary = decryptSensitiveField(decodedSummary, workspaceId);
            } catch {
              decodedSummary = '[Encrypted audit entry — key unavailable]';
            }
          }
          return {
            id: r.id,
            actorId: r.actor_id,
            actionType: r.action_type,
            summary: decodedSummary,
            piiRedactedCount: Number(r.pii_redacted_count ?? 0),
            createdAt: String(r.created_at),
            undoneAt: r.undone_at ? String(r.undone_at) : null,
          };
        });
      },
      auditTrail,
    );

    memoryChunkCount = await safeSubquery(
      tx,
      'gov_mem_cnt',
      async () => {
        const cnt = await tx.one(`SELECT COUNT(*)::int AS c FROM fw_ai.memory_chunks WHERE workspace_id = $1`, [workspaceId]);
        return Number(cnt?.c ?? 0);
      },
      0,
    );
  }

  const agentWallet = await getAgentWallet(tx, workspaceId, curMonth);
  const hygiene = detectOutlierAndQualityIssues(mapped.events, {
    monthlyIncomeVnd: mapped.monthlyIncomeVnd,
    learnedRules: [...learnedAliases, ...DEFAULT_MERCHANT_ALIASES],
    clockIso: factsPayload?.clock || `${curMonth}-25`,
  });

  const encryptionKeyConfigured = Boolean(process.env.FW_DATA_ENCRYPTION_KEY?.trim());
  const totalPiiRedacted = auditTrail.reduce((sum, a) => sum + Number(a.piiRedactedCount || 0), 0);

  return {
    workspaceId,
    securityAndPrivacy: {
      encryptionInTransit: 'TLS 1.3 / Cloudflare Zero-Trust',
      encryptionAtRest: encryptionKeyConfigured
        ? 'AES-256-GCM Field Encryption + PostgreSQL FORCE RLS'
        : 'PostgreSQL Storage + FORCE RLS (FW_DATA_ENCRYPTION_KEY chưa bật)',
      rowLevelSecurity: true,
      piiRedactionGate: true,
      decree13Compliance: true,
      consentVersion,
      encryptionKeyConfigured,
      encryption: {
        algorithm: 'AES-256-GCM',
        fieldLevelActive: encryptionKeyConfigured,
        rlsActive: true,
        piiMaskingActive: true,
      },
      totalPiiRedacted,
      consents,
      consentUpdatedAt,
    },
    lineageAndAudit: {
      totalEvents: mapped.events.length,
      bySource: mapped.bySource,
      auditTrail,
    },
    dataQuality: {
      hygiene,
      merchantAliases: [...learnedAliases, ...DEFAULT_MERCHANT_ALIASES.slice(0, 10)],
    },
    userControl: {
      aiPermissionTier,
      aiPermissionExpiresAt,
      agentWallet,
      memoryChunkCount,
    },
  };
}

export async function updateDataConsents(
  tx: Tx | null,
  workspaceId: string,
  actorId: string,
  purposes: ConsentPurpose[],
  opts?: { isNewWorkspace?: boolean },
): Promise<{ consents: ConsentPurpose[]; updatedAt: string }> {
  // Chỉ nhận mục đích đã biết; xác nhận đủ 18 tuổi đã có thì giữ sang bản ghi mới (đổi lựa chọn không làm mất nó).
  const normalizedInput: ConsentPurpose[] = [];
  for (const p of purposes) {
    if (!ALL_CONSENT_PURPOSES.has(p)) continue;
    normalizedInput.push(p);
    if (p === 'ai_memory' && !purposes.includes('semantic_memory_rag')) normalizedInput.push('semantic_memory_rag');
  }
  const clean = [...new Set(normalizedInput)];
  const nowIso = new Date().toISOString();
  if (tx) {
    if (!opts?.isNewWorkspace && !clean.includes(AGE_ATTESTATION)) {
      const prev = await safeSubquery(
        tx,
        'gov_consent_prev_age',
        async () =>
          tx.one(
            `SELECT purposes FROM fw_ai.user_data_consents
             WHERE workspace_id = $1 AND revoked_at IS NULL ORDER BY granted_at DESC LIMIT 1`,
            [workspaceId],
          ),
        null,
      );
      if (Array.isArray(prev?.purposes) && prev.purposes.includes(AGE_ATTESTATION)) clean.push(AGE_ATTESTATION);
    }
    if (!opts?.isNewWorkspace) {
      await tx.query(`UPDATE fw_ai.user_data_consents SET revoked_at = clock_timestamp() WHERE workspace_id = $1 AND revoked_at IS NULL`, [
        workspaceId,
      ]);
    }
    await tx.query(
      `INSERT INTO fw_ai.user_data_consents(workspace_id, id, actor_id, consent_version, purposes)
       VALUES ($1,$2,$3,$4,$5::jsonb)`,
      [workspaceId, token(), actorId, DEFAULT_CONSENT_VERSION, JSON.stringify(clean)],
    );
    const consentSummary = `Cập nhật đồng thuận NĐ 356/2025 (${clean.length} phạm vi)`;
    await tx.query(
      `INSERT INTO fw_ai.ai_audit_trail(workspace_id, id, actor_id, action_type, summary)
       VALUES ($1,$2,$3,'consent_update',$4)`,
      [workspaceId, token(), actorId, sealAuditSummary(consentSummary, workspaceId)],
    );
  } else {
    if (!clean.includes(AGE_ATTESTATION) && MEM_CONSENTS.get(workspaceId)?.purposes.includes(AGE_ATTESTATION)) clean.push(AGE_ATTESTATION);
    MEM_CONSENTS.set(workspaceId, { purposes: clean, updatedAt: nowIso });
    pushMemAudit(workspaceId, actorId, 'consent_update', `Cập nhật đồng thuận NĐ 356/2025 (${clean.length} phạm vi)`);
  }
  return { consents: clean, updatedAt: nowIso };
}

export async function updateAiPermissionTier(
  tx: Tx | null,
  workspaceId: string,
  actorId: string,
  opts: { tier?: AiPermissionTier; expiresInDays?: number; revoke?: boolean; curMonth?: string },
): Promise<{ aiPermissionTier: AiPermissionTier; aiPermissionExpiresAt: string | null; walletPaused: boolean }> {
  const tier: AiPermissionTier = opts.revoke ? 'read_only' : opts.tier ?? 'co_pilot';
  const walletPaused = tier === 'read_only';
  const days = (AUTO_TIER_DAYS as readonly number[]).includes(Number(opts.expiresInDays)) ? Number(opts.expiresInDays) : 7;
  const expiresAt = tier === 'auto_envelope' ? new Date(Date.now() + days * 86_400_000).toISOString() : null;

  const wallet = await getAgentWallet(tx, workspaceId, opts.curMonth || vnMonth());
  await saveAgentWallet(tx, { ...wallet, paused: walletPaused });

  if (tx) {
    await tx.query(
      `INSERT INTO fw_commerce.user_finance_profile(workspace_id, ai_permission_tier, ai_permission_expires_at)
       VALUES ($1,$2,$3)
       ON CONFLICT (workspace_id) DO UPDATE SET
         ai_permission_tier = excluded.ai_permission_tier,
         ai_permission_expires_at = excluded.ai_permission_expires_at,
         updated_at = clock_timestamp()`,
      [workspaceId, tier, expiresAt],
    );
    const permSummary = walletPaused
      ? 'Thu hồi quyền AI chủ động -> Read-Only & Pause Ví AI'
      : `Cấp quyền AI mức ${tier} (${days} ngày)`;
    await tx.query(
      `INSERT INTO fw_ai.ai_audit_trail(workspace_id, id, actor_id, action_type, summary)
       VALUES ($1,$2,$3,'ai_permission',$4)`,
      [workspaceId, token(), actorId, sealAuditSummary(permSummary, workspaceId)],
    );
  } else {
    MEM_PERMISSIONS.set(workspaceId, { tier, expiresAt });
    pushMemAudit(
      workspaceId,
      actorId,
      'ai_permission',
      walletPaused ? 'Thu hồi quyền AI chủ động -> Read-Only & Pause Ví AI' : `Cấp quyền AI mức ${tier} (${days} ngày)`,
    );
  }

  return { aiPermissionTier: tier, aiPermissionExpiresAt: expiresAt, walletPaused };
}

function csvCell(val: unknown): string {
  const s = String(val ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function exportWorkspaceDataBundle(
  tx: Tx | null,
  workspaceId: string,
  factsPayload: any,
): Promise<ExportDataBundle> {
  const overview = await getGovernanceOverview(tx, workspaceId, factsPayload);
  const events: any[] = factsPayload?.events ?? [];
  const header = 'id,date,kind,amount_vnd,category,account,source,description';
  // CSV để mở bằng Excel: chỉ gồm giao dịch đang có hiệu lực. Bản JSON giữ đủ lịch sử, kể cả khoản đã xóa và dòng đảo.
  const effective = events.filter((raw) => {
    const p = raw.payload ?? raw;
    return (p.posting ?? 'posted') === 'posted' && !p.reversalOf;
  });
  const rows = effective.map((raw) => {
    const p = raw.payload ?? raw;
    return [
      raw.id,
      p.date ?? '',
      p.kind ?? 'expense',
      p.amount?.value ?? p.amount ?? 0,
      p.category ?? '',
      p.accountId ?? p.account ?? '',
      p.source ?? '',
      p.description ?? '',
    ]
      .map(csvCell)
      .join(',');
  });

  return {
    jsonBundle: {
      exportedAt: new Date().toISOString(),
      workspaceId,
      governance: overview.securityAndPrivacy,
      aiPermission: overview.userControl.aiPermissionTier,
      accounts: factsPayload?.accounts ?? [],
      events,
      goals: factsPayload?.goals ?? [],
      plans: factsPayload?.plans ?? [],
      auditTrail: overview.lineageAndAudit.auditTrail,
    },
    csvTransactions: [header, ...rows].join('\n'),
  };
}

export async function executeRightToBeForgotten(
  tx: Tx | null,
  workspaceId: string,
  actorId: string,
  curMonth = vnMonth(),
): Promise<{
  forgotten: boolean;
  deletedMemoryChunks: number;
  revokedConsents: number;
  aiPermissionTier: AiPermissionTier;
  walletPaused: boolean;
}> {
  let deletedMemoryChunks = 0;
  let revokedConsents = 0;

  if (tx) {
    const delRes = await tx.query(`DELETE FROM fw_ai.memory_chunks WHERE workspace_id = $1`, [workspaceId]);
    deletedMemoryChunks = delRes.rowCount ?? 0;
    const revRes = await tx.query(
      `UPDATE fw_ai.user_data_consents SET revoked_at = clock_timestamp()
       WHERE workspace_id = $1 AND revoked_at IS NULL`,
      [workspaceId],
    );
    revokedConsents = revRes.rowCount ?? 0;
    // AI-derived personal data goes too; the ledger and its receipt lines stay because they are the
    // user's own financial records (export them first from /privacy-center if needed).
    await tx.query(`DELETE FROM fw_commerce.merchant_aliases WHERE workspace_id = $1 AND learned_from_user = true`, [workspaceId]);
    await tx.query(`DELETE FROM fw_commerce.wishlist_price_history WHERE workspace_id = $1`, [workspaceId]);
    await tx.query(`DELETE FROM fw_commerce.shopping_watchlist WHERE workspace_id = $1`, [workspaceId]);
    await tx.query(
      `UPDATE fw_commerce.payment_intents SET status = 'cancelled' WHERE workspace_id = $1 AND status IN ('pending', 'authorized')`,
      [workspaceId],
    );
    await tx.query(
      `UPDATE fw_ai.ai_audit_trail SET before_snapshot = '{}'::jsonb, after_snapshot = '{}'::jsonb, summary = '[đã xóa theo yêu cầu]'
       WHERE workspace_id = $1`,
      [workspaceId],
    );
    const forgetSummary = 'Right to be Forgotten: Xóa vector ký ức, quy tắc tự học, wishlist, ảnh chụp nhật ký AI; hủy lệnh chờ; thu hồi đồng thuận & khóa Ví AI';
    await tx.query(
      `INSERT INTO fw_ai.ai_audit_trail(workspace_id, id, actor_id, action_type, summary)
       VALUES ($1,$2,$3,'right_to_be_forgotten',$4)`,
      [workspaceId, token(), actorId, sealAuditSummary(forgetSummary, workspaceId)],
    );
  } else {
    revokedConsents = (MEM_CONSENTS.get(workspaceId)?.purposes ?? DEFAULT_CONSENTS).length;
    MEM_CONSENTS.set(workspaceId, { purposes: [], updatedAt: new Date().toISOString() });
    pushMemAudit(
      workspaceId,
      actorId,
      'right_to_be_forgotten',
      'Right to be Forgotten: Xóa toàn bộ vector ký ức, thu hồi đồng thuận & khóa Ví AI',
    );
  }

  const perm = await updateAiPermissionTier(tx, workspaceId, actorId, { revoke: true, curMonth });

  return {
    forgotten: true,
    deletedMemoryChunks,
    revokedConsents,
    aiPermissionTier: perm.aiPermissionTier,
    walletPaused: perm.walletPaused,
  };
}
