import { createHmac } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { verifyCloudflareAccessHeaders } from './admin-access-slo.ts';
import { hasActiveSupportGrant, recordSupportReadEvent } from './personal-data-port.ts';

export type SensitiveApprovalAction =
  | 'restore_backup'
  | 'delete_user_account'
  | 'security_config_change';

export interface SanitizedOpsAccountSummary {
  id: string;
  workspaceId: string;
  status: 'active' | 'locked' | 'restricted';
  activeSessionsCount: number;
  devicesCount: number;
  supportGrantActive: boolean;
}

export interface HmacAuditEntry {
  seq: number;
  action: string;
  targetId: string;
  reason: string;
  actorEmail: string;
  createdAtIso: string;
  prevHash: string;
  entryHash: string;
}

export interface TwoPersonApprovalRecord {
  id: string;
  actionType: SensitiveApprovalAction;
  targetId: string;
  reason: string;
  creatorId: string;
  status: 'pending' | 'approved' | 'rejected';
  approverId: string | null;
  createdAtIso: string;
  decidedAtIso: string | null;
}

export interface OpsFeatureFlag {
  name: string;
  enabled: boolean;
  rolloutPct: number;
  allowlistSubjects: string[];
  owner: string;
  expiresAtIso: string | null;
  description: string;
  updatedAtIso: string;
  expired: boolean;
}

const GENESIS_HASH = '0'.repeat(64);
const SENSITIVE_ACTIONS = new Set<SensitiveApprovalAction>([
  'restore_backup',
  'delete_user_account',
  'security_config_change',
]);

function computeAuditHash(
  secret: string,
  payload: Omit<HmacAuditEntry, 'entryHash'>,
): string {
  const canonical = [
    payload.seq,
    payload.prevHash,
    payload.actorEmail,
    payload.action,
    payload.targetId,
    payload.reason,
    payload.createdAtIso,
  ].join('|');
  return createHmac('sha256', secret).update(canonical).digest('hex');
}

export function verifyHmacAuditChain(
  entries: HmacAuditEntry[],
  secret: string,
): { intact: boolean; brokenAtSeq: number | null; count: number } {
  let expectedPrev = GENESIS_HASH;
  for (const entry of entries) {
    if (entry.prevHash !== expectedPrev) {
      return { intact: false, brokenAtSeq: entry.seq, count: entries.length };
    }
    const expectedHash = computeAuditHash(secret, {
      seq: entry.seq,
      action: entry.action,
      targetId: entry.targetId,
      reason: entry.reason,
      actorEmail: entry.actorEmail,
      createdAtIso: entry.createdAtIso,
      prevHash: entry.prevHash,
    });
    if (entry.entryHash !== expectedHash) {
      return { intact: false, brokenAtSeq: entry.seq, count: entries.length };
    }
    expectedPrev = entry.entryHash;
  }
  return { intact: true, brokenAtSeq: null, count: entries.length };
}

function isFlagExpired(expiresAtIso: string | null, nowMs = Date.now()): boolean {
  if (!expiresAtIso) return false;
  const parsed = Date.parse(expiresAtIso);
  return Number.isFinite(parsed) && nowMs > parsed;
}

function createInitialFlags(): Map<string, Omit<OpsFeatureFlag, 'expired'>> {
  const now = new Date().toISOString();
  const seeds: Array<Omit<OpsFeatureFlag, 'expired' | 'updatedAtIso'>> = [
    { name: 'ai.assistant.enabled', enabled: true, rolloutPct: 100, allowlistSubjects: [], owner: 'platform-ai', expiresAtIso: null, description: 'Master switch for AI conversational assistant' },
    { name: 'ai.ocr.enabled', enabled: true, rolloutPct: 100, allowlistSubjects: [], owner: 'platform-ai', expiresAtIso: null, description: 'Master switch for bill/statement screenshot OCR' },
    { name: 'ai.voice.enabled', enabled: true, rolloutPct: 100, allowlistSubjects: [], owner: 'platform-ai', expiresAtIso: null, description: 'Master switch for voice-to-text & TTS features' },
    { name: 'demo.sandbox.enabled', enabled: true, rolloutPct: 100, allowlistSubjects: [], owner: 'growth', expiresAtIso: null, description: 'Interactive demo sandbox workspace for unauthenticated visitors' },
    { name: 'commerce.advisor.enabled', enabled: true, rolloutPct: 100, allowlistSubjects: [], owner: 'commerce', expiresAtIso: null, description: 'Pre-purchase affordability advisor' },
    { name: 'offline.queue.enabled', enabled: true, rolloutPct: 100, allowlistSubjects: [], owner: 'core', expiresAtIso: null, description: 'IndexedDB offline write-queue & sync engine' },
    { name: 'commerce.affiliate.enabled', enabled: false, rolloutPct: 0, allowlistSubjects: [], owner: 'commerce', expiresAtIso: null, description: 'Disclosed commerce affiliate redirections' },
  ];
  const map = new Map<string, Omit<OpsFeatureFlag, 'expired'>>();
  for (const s of seeds) {
    map.set(s.name, { ...s, updatedAtIso: now });
  }
  return map;
}

export function registerAdminApprovalAndFlagRoutes(
  app: FastifyInstance,
  deps: { config: { profile: string; mode?: string; edgeSharedSecret?: string } },
): void {
  const isProd = deps.config.mode === 'production';
  const hmacSecret = deps.config.edgeSharedSecret || 'finweave-dev-ops-audit-hmac-key';

  const sanitizedAccounts = new Map<string, Omit<SanitizedOpsAccountSummary, 'supportGrantActive'>>([
    ['SAAS_001', { id: 'SAAS_001', workspaceId: 'WORKSPACE_001', status: 'active', activeSessionsCount: 2, devicesCount: 2 }],
    ['WORKSPACE_001', { id: 'SAAS_001', workspaceId: 'WORKSPACE_001', status: 'active', activeSessionsCount: 2, devicesCount: 2 }],
    ['SAAS_002', { id: 'SAAS_002', workspaceId: 'WORKSPACE_002', status: 'restricted', activeSessionsCount: 0, devicesCount: 1 }],
  ]);

  const auditChain: HmacAuditEntry[] = [];
  const approvals = new Map<string, TwoPersonApprovalRecord>();
  const featureFlags = createInitialFlags();

  const checkAccess = (req: FastifyRequest) =>
    verifyCloudflareAccessHeaders(req, {
      isProduction: isProd,
      userCookiePresent: Boolean(req.headers.cookie?.includes('fw_user_session=')),
    });

  const appendAudit = (actorEmail: string, action: string, targetId: string, reason: string): HmacAuditEntry => {
    const seq = auditChain.length + 1;
    const prevHash = auditChain.length ? auditChain[auditChain.length - 1].entryHash : GENESIS_HASH;
    const base: Omit<HmacAuditEntry, 'entryHash'> = {
      seq,
      action,
      targetId,
      reason,
      actorEmail,
      createdAtIso: new Date().toISOString(),
      prevHash,
    };
    const entry: HmacAuditEntry = { ...base, entryHash: computeAuditHash(hmacSecret, base) };
    auditChain.push(entry);
    return entry;
  };

  // Initial seed approval so admin console immediately shows two-person workflow
  const seedCreatedAt = new Date().toISOString();
  approvals.set('APR-001', {
    id: 'APR-001',
    actionType: 'security_config_change',
    targetId: 'ops-policy-ip-allowlist',
    reason: 'Cập nhật dải IP văn phòng hỗ trợ cho cổng quản trị',
    creatorId: 'ops-alice@finweave.vn',
    status: 'pending',
    approverId: null,
    createdAtIso: seedCreatedAt,
    decidedAtIso: null,
  });

  app.get('/v2/ops/accounts/:internalId', async (req, reply) => {
    const access = checkAccess(req);
    if (!access.allowed) {
      return reply.code(403).send({ error: access.reason ?? 'FORBIDDEN' });
    }
    const { internalId } = req.params as { internalId: string };
    const cleanId = internalId.trim();
    const record = sanitizedAccounts.get(cleanId) ?? {
      id: cleanId,
      workspaceId: cleanId.startsWith('WORKSPACE_') ? cleanId : `WORKSPACE_${cleanId}`,
      status: 'active' as const,
      activeSessionsCount: 1,
      devicesCount: 1,
    };
    const grantActive = hasActiveSupportGrant(record.workspaceId);
    if (grantActive) {
      recordSupportReadEvent(record.workspaceId, access.email ?? 'ops-operator', 'ops.accounts.read');
    }
    const summary: SanitizedOpsAccountSummary = {
      id: record.id,
      workspaceId: record.workspaceId,
      status: record.status,
      activeSessionsCount: record.activeSessionsCount,
      devicesCount: record.devicesCount,
      supportGrantActive: grantActive,
    };
    return reply.send({ account: summary });
  });

  app.post('/v2/ops/audit/preview', async (req, reply) => {
    const access = checkAccess(req);
    if (!access.allowed) {
      return reply.code(403).send({ error: access.reason ?? 'FORBIDDEN' });
    }
    const body = (req.body ?? {}) as { action?: string; targetId?: string; reason?: string };
    if (!body.reason || body.reason.trim().length < 3) {
      return reply.code(400).send({ error: 'AUDIT_REASON_REQUIRED' });
    }
    return reply.send({
      previewToken: `prev_${Date.now().toString(36)}`,
      action: body.action || 'ops_config_review',
      targetId: body.targetId || 'system',
      reason: body.reason.trim(),
      actorEmail: access.email,
      requiresConfirmation: true,
    });
  });

  app.post('/v2/ops/audit/confirm', async (req, reply) => {
    const access = checkAccess(req);
    if (!access.allowed) {
      return reply.code(403).send({ error: access.reason ?? 'FORBIDDEN' });
    }
    const body = (req.body ?? {}) as { action?: string; targetId?: string; reason?: string };
    if (!body.reason || body.reason.trim().length < 3) {
      return reply.code(400).send({ error: 'AUDIT_REASON_REQUIRED' });
    }
    const entry = appendAudit(
      access.email ?? 'ops-operator',
      body.action || 'ops_config_review',
      body.targetId || 'system',
      body.reason.trim(),
    );
    return reply.code(201).send({ entry, verification: verifyHmacAuditChain(auditChain, hmacSecret) });
  });

  app.get('/v2/ops/audit/verify-chain', async (req, reply) => {
    const access = checkAccess(req);
    if (!access.allowed) {
      return reply.code(403).send({ error: access.reason ?? 'FORBIDDEN' });
    }
    return reply.send({
      entries: auditChain,
      verification: verifyHmacAuditChain(auditChain, hmacSecret),
    });
  });

  app.get('/v2/ops/approvals', async (req, reply) => {
    const access = checkAccess(req);
    if (!access.allowed) {
      return reply.code(403).send({ error: access.reason ?? 'FORBIDDEN' });
    }
    return reply.send({ approvals: Array.from(approvals.values()).reverse() });
  });

  app.post('/v2/ops/approvals', async (req, reply) => {
    const access = checkAccess(req);
    if (!access.allowed) {
      return reply.code(403).send({ error: access.reason ?? 'FORBIDDEN' });
    }
    const body = (req.body ?? {}) as {
      actionType?: SensitiveApprovalAction;
      targetId?: string;
      reason?: string;
      creatorId?: string;
    };
    if (!body.actionType || !SENSITIVE_ACTIONS.has(body.actionType)) {
      return reply.code(400).send({ error: 'INVALID_APPROVAL_ACTION_TYPE' });
    }
    if (!body.reason || body.reason.trim().length < 3) {
      return reply.code(400).send({ error: 'APPROVAL_REASON_REQUIRED' });
    }
    const id = `APR-${String(approvals.size + 1).padStart(3, '0')}`;
    const record: TwoPersonApprovalRecord = {
      id,
      actionType: body.actionType,
      targetId: (body.targetId || 'target').trim(),
      reason: body.reason.trim(),
      creatorId: (body.creatorId || access.email || 'ops-creator').trim(),
      status: 'pending',
      approverId: null,
      createdAtIso: new Date().toISOString(),
      decidedAtIso: null,
    };
    approvals.set(id, record);
    appendAudit(record.creatorId, `approval_request:${record.actionType}`, record.targetId, record.reason);
    return reply.code(201).send({ approval: record });
  });

  app.post('/v2/ops/approvals/:id/approve', async (req, reply) => {
    const access = checkAccess(req);
    if (!access.allowed) {
      return reply.code(403).send({ error: access.reason ?? 'FORBIDDEN' });
    }
    const { id } = req.params as { id: string };
    const existing = approvals.get(id);
    if (!existing) {
      return reply.code(404).send({ error: 'APPROVAL_NOT_FOUND' });
    }
    if (existing.status !== 'pending') {
      return reply.code(409).send({ error: 'APPROVAL_ALREADY_DECIDED', approval: existing });
    }
    const body = (req.body ?? {}) as { approverId?: string; decision?: 'approved' | 'rejected' };
    const approverId = (body.approverId || access.email || '').trim();
    if (!approverId || approverId === existing.creatorId) {
      return reply.code(403).send({
        error: 'SELF_APPROVAL_FORBIDDEN',
        message: 'Người tạo yêu cầu không thể tự duyệt thao tác nhạy cảm (bắt buộc hai người duyệt).',
      });
    }
    existing.status = body.decision === 'rejected' ? 'rejected' : 'approved';
    existing.approverId = approverId;
    existing.decidedAtIso = new Date().toISOString();
    appendAudit(approverId, `approval_${existing.status}:${existing.actionType}`, existing.targetId, existing.reason);
    return reply.send({ approval: existing });
  });

  app.get('/v2/ops/feature-flags', async (req, reply) => {
    const access = checkAccess(req);
    if (!access.allowed) {
      return reply.code(403).send({ error: access.reason ?? 'FORBIDDEN' });
    }
    const flags: OpsFeatureFlag[] = Array.from(featureFlags.values()).map((f) => ({
      ...f,
      expired: isFlagExpired(f.expiresAtIso),
    }));
    return reply.send({ flags });
  });

  app.put('/v2/ops/feature-flags', async (req, reply) => {
    const access = checkAccess(req);
    if (!access.allowed) {
      return reply.code(403).send({ error: access.reason ?? 'FORBIDDEN' });
    }
    const body = (req.body ?? {}) as Partial<OpsFeatureFlag>;
    const name = (body.name || '').trim();
    if (!name) {
      return reply.code(400).send({ error: 'FLAG_NAME_REQUIRED' });
    }
    const prev = featureFlags.get(name);
    const rolloutPct = Math.max(0, Math.min(100, Math.round(Number(body.rolloutPct ?? prev?.rolloutPct ?? 100))));
    const updated: Omit<OpsFeatureFlag, 'expired'> = {
      name,
      enabled: body.enabled ?? prev?.enabled ?? false,
      rolloutPct,
      allowlistSubjects: Array.isArray(body.allowlistSubjects)
        ? body.allowlistSubjects.map((s) => String(s).trim()).filter(Boolean)
        : (prev?.allowlistSubjects ?? []),
      owner: (body.owner ?? prev?.owner ?? 'platform').trim(),
      expiresAtIso: body.expiresAtIso !== undefined ? (body.expiresAtIso || null) : (prev?.expiresAtIso ?? null),
      description: (body.description ?? prev?.description ?? '').trim(),
      updatedAtIso: new Date().toISOString(),
    };
    featureFlags.set(name, updated);
    appendAudit(access.email ?? 'ops-operator', 'feature_flag_upsert', name, `enabled=${updated.enabled}, rollout=${updated.rolloutPct}%`);
    return reply.send({ flag: { ...updated, expired: isFlagExpired(updated.expiresAtIso) } });
  });

  app.delete('/v2/ops/feature-flags/:name', async (req, reply) => {
    const access = checkAccess(req);
    if (!access.allowed) {
      return reply.code(403).send({ error: access.reason ?? 'FORBIDDEN' });
    }
    const { name } = req.params as { name: string };
    const clean = decodeURIComponent(name).trim();
    const deleted = featureFlags.delete(clean);
    if (!deleted) {
      return reply.code(404).send({ error: 'FLAG_NOT_FOUND' });
    }
    appendAudit(access.email ?? 'ops-operator', 'feature_flag_delete', clean, 'Xóa cờ tính năng không còn dùng');
    return reply.send({ deleted: true, name: clean });
  });
}
