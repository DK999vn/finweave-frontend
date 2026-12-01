import { randomBytes, randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { executeRightToBeForgotten, exportWorkspaceDataBundle } from './data-governance.ts';
import { fail } from './errors.ts';
import { safeSubquery, unitOfWork, type Tx } from './uow.ts';

export interface DeletionStateRecord {
  workspaceId: string;
  status: 'none' | 'frozen' | 'crypto_shredded' | 'erased' | 'cancelled';
  mode: '7d' | 'immediate';
  freezeActive: boolean;
  scheduledEraseAtIso: string | null;
  keyShreddedAtIso: string | null;
  emailNotices: string[];
}

export interface ExportTokenRecord {
  token: string;
  workspaceId: string;
  format: 'json' | 'csv';
  expiresAtIso: string;
  used: boolean;
  payloadText: string;
}

const exportTokens = new Map<string, ExportTokenRecord>();
const deletionStatesByWs = new Map<string, DeletionStateRecord>();
const shreddedKeyWorkspaces = new Set<string>();
const supportGrantsByWs = new Map<string, { active: boolean; readOnly: true; expiresAtIso: string | null; logs: { id: string; actorLabel: string; accessedAtIso: string; scope: string }[] }>();

export function hasActiveSupportGrant(workspaceId: string, nowMs = Date.now()): boolean {
  const g = supportGrantsByWs.get(workspaceId);
  return Boolean(g?.active && g.expiresAtIso && nowMs <= Date.parse(g.expiresAtIso));
}

export function recordSupportReadEvent(workspaceId: string, actorLabel: string, scope: string, nowIso = new Date().toISOString()): void {
  const g = supportGrantsByWs.get(workspaceId);
  if (!g) return;
  g.logs.unshift({ id: `sup-${Date.now()}`, actorLabel, accessedAtIso: nowIso, scope });
  g.logs = g.logs.slice(0, 50);
}

export const PersonalDataPort = {
  async export(params: {
    tx: Tx;
    workspaceId: string;
    factsPayload: Record<string, unknown>;
    format: 'json' | 'csv';
    reauthVerified: boolean;
    securityLockedUntilIso?: string | null;
    nowIso: string;
  }): Promise<ExportTokenRecord> {
    if (params.securityLockedUntilIso && Date.parse(params.nowIso) < Date.parse(params.securityLockedUntilIso)) {
      const e = new Error('SECURITY_LOCK_ACTIVE_24H') as Error & { statusCode?: number };
      e.statusCode = 403;
      throw e;
    }
    if (!params.reauthVerified) {
      const e = new Error('REAUTH_REQUIRED') as Error & { statusCode?: number };
      e.statusCode = 403;
      throw e;
    }
    const bundle = await exportWorkspaceDataBundle(params.tx, params.workspaceId, params.factsPayload);
    const payloadText =
      params.format === 'csv'
        ? '\uFEFF' + bundle.csvTransactions
        : JSON.stringify({ ...bundle.jsonBundle, modulesExported: ['ledger', 'planning', 'ai_governance', 'privacy'] }, null, 2);
    const token = randomBytes(24).toString('hex');
    const expiresAtIso = new Date((Date.parse(params.nowIso) || Date.now()) + 86_400_000).toISOString();
    const rec: ExportTokenRecord = { token, workspaceId: params.workspaceId, format: params.format, expiresAtIso, used: false, payloadText };
    exportTokens.set(token, rec);
    return rec;
  },

  async erase(params: {
    tx: Tx;
    workspaceId: string;
    actorId: string;
    mode: 'ai_memory' | 'account_7d' | 'account_immediate';
    reauthVerified: boolean;
    confirmPhrase?: string;
    nowIso: string;
  }): Promise<DeletionStateRecord> {
    if (params.mode === 'ai_memory') {
      await executeRightToBeForgotten(params.tx, params.workspaceId, params.actorId);
      return loadDeletionState(params.tx, params.workspaceId);
    }
    if (!params.reauthVerified) {
      const e = new Error('REAUTH_REQUIRED') as Error & { statusCode?: number };
      e.statusCode = 403;
      throw e;
    }
    if ((params.confirmPhrase ?? '').trim().toUpperCase() !== 'XOA TAI KHOAN') {
      const e = new Error('CONFIRM_PHRASE_REQUIRED') as Error & { statusCode?: number };
      e.statusCode = 400;
      throw e;
    }
    const nowMs = Date.parse(params.nowIso) || Date.now();
    if (params.mode === 'account_immediate') {
      await executeRightToBeForgotten(params.tx, params.workspaceId, params.actorId);
      shreddedKeyWorkspaces.add(params.workspaceId);
      const rec: DeletionStateRecord = {
        workspaceId: params.workspaceId,
        status: 'erased',
        mode: 'immediate',
        freezeActive: true,
        scheduledEraseAtIso: new Date(nowMs).toISOString(),
        keyShreddedAtIso: new Date(nowMs).toISOString(),
        emailNotices: [`${new Date(nowMs).toISOString()}: Đã gửi email xác nhận xóa ngay & tiêu hủy khóa mã hóa workspace.`],
      };
      await persistDeletionState(params.tx, rec);
      return rec;
    }
    const scheduledMs = nowMs + 7 * 86_400_000;
    const rec: DeletionStateRecord = {
      workspaceId: params.workspaceId,
      status: 'frozen',
      mode: '7d',
      freezeActive: true,
      scheduledEraseAtIso: new Date(scheduledMs).toISOString(),
      keyShreddedAtIso: null,
      emailNotices: [
        `${new Date(nowMs).toISOString()}: Đã tiếp nhận yêu cầu xóa tài khoản (đóng băng AI/job ngay).`,
        `Lịch nhắc email 24h trước khi xóa: ${new Date(scheduledMs - 86_400_000).toISOString()}.`,
      ],
    };
    await persistDeletionState(params.tx, rec);
    return rec;
  },
};

export function getWorkspaceDeletionState(workspaceId: string): DeletionStateRecord {
  return (
    deletionStatesByWs.get(workspaceId) ?? {
      workspaceId,
      status: 'none',
      mode: '7d',
      freezeActive: false,
      scheduledEraseAtIso: null,
      keyShreddedAtIso: null,
      emailNotices: [],
    }
  );
}

/**
 * G20: trạng thái xóa tài khoản lưu bền ở fw_privacy.deletion_requests (023, policy ở 024) thay vì chỉ trong bộ nhớ,
 * để khởi động lại hay chạy nhiều instance không làm mất yêu cầu xóa. Bảng chưa có (DB cũ) thì dùng bản trong bộ nhớ.
 */
export async function persistDeletionState(tx: Tx | null, rec: DeletionStateRecord): Promise<void> {
  deletionStatesByWs.set(rec.workspaceId, rec);
  if (rec.status === 'crypto_shredded' || rec.keyShreddedAtIso) shreddedKeyWorkspaces.add(rec.workspaceId);
  if (!tx || rec.status === 'none') return;
  await safeSubquery(tx, 'privacy_deletion_save', async () => {
    await tx.query(
      `INSERT INTO fw_privacy.deletion_requests(workspace_id, status, mode, freeze_active, scheduled_erase_at, key_shredded_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, clock_timestamp())
       ON CONFLICT (workspace_id) DO UPDATE SET status = excluded.status, mode = excluded.mode, freeze_active = excluded.freeze_active,
         scheduled_erase_at = excluded.scheduled_erase_at, key_shredded_at = excluded.key_shredded_at, updated_at = clock_timestamp()`,
      [rec.workspaceId, rec.status, rec.mode, rec.freezeActive, rec.scheduledEraseAtIso ?? new Date().toISOString(), rec.keyShreddedAtIso],
    );
  }, undefined);
}

export async function loadDeletionState(tx: Tx | null, workspaceId: string): Promise<DeletionStateRecord> {
  const mem = getWorkspaceDeletionState(workspaceId);
  if (!tx) return mem;
  const row = await safeSubquery(tx, 'privacy_deletion_load', async () =>
    tx.one(`SELECT status, mode, freeze_active, scheduled_erase_at, key_shredded_at FROM fw_privacy.deletion_requests WHERE workspace_id = $1`, [workspaceId]), null);
  if (!row) return mem;
  return {
    ...mem,
    workspaceId,
    status: row.status === 'requested' ? 'frozen' : row.status,
    mode: row.mode,
    freezeActive: Boolean(row.freeze_active),
    scheduledEraseAtIso: row.scheduled_erase_at ? new Date(row.scheduled_erase_at).toISOString() : null,
    keyShreddedAtIso: row.key_shredded_at ? new Date(row.key_shredded_at).toISOString() : null,
  };
}

export function isWorkspaceKeyShredded(workspaceId: string): boolean {
  return shreddedKeyWorkspaces.has(workspaceId);
}

export function registerPersonalDataPortRoutes(
  app: FastifyInstance,
  deps: {
    config: { profile: string; origin: string };
    pool: Pool;
    identity: { actor: (tx: Tx, env: any, http: FastifyRequest) => Promise<any> };
    authorizeWorkspace: (tx: Tx, actor: any, req: any) => Promise<any>;
    loadWorkspaceFacts: (tx: Tx, w: any) => Promise<any>;
    ownedWorkspaceIds: (tx: Tx, identityId: string) => Promise<string[]>;
  },
): void {
  // Envelope giống endpointEnvelope ở app.ts: có `mutation` thì identity.actor bắt buộc header X-FW-CSRF
  // (trước đây thiếu trường này nên các lệnh POST xóa tài khoản không bị kiểm CSRF).
  const env = (mutate: boolean) => ({
    contractVersion: '2.0.0', requestId: 'endpoint-auth', operationId: 'getSession', workspaceId: null, input: {},
    mutation: mutate ? { idempotencyKey: 'endpoint-auth', expectedWorkspaceVersion: null, expectedObjectVersions: {}, previewToken: null } : null,
  });
  /** G13, FR-AUTH-09: server tự xác định phiên vừa xác thực lại trong 5 phút, không tin cờ do client gửi. */
  const freshReauth = (actor: any) => Boolean(actor?.session?.reauth_at) && new Date(actor.session.reauth_at).getTime() >= actor.now - 300_000;
  const withWs = async <T>(http: FastifyRequest, wsInput: string | undefined, mutate: boolean, fn: (w: any, actorId: string, tx: Tx, nowIso: string, reauthVerified: boolean) => Promise<T>) => {
    if (deps.config.profile !== 'user' || (http.headers.origin !== undefined && http.headers.origin !== deps.config.origin)) fail('FORBIDDEN', 403);
    return unitOfWork(deps.pool, async (tx) => {
      const actor = await deps.identity.actor(tx, env(mutate), http);
      const wsId = (wsInput ?? '').trim() || (await deps.ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await deps.authorizeWorkspace(tx, actor, { ...env(false), workspaceId: wsId });
      await tx.context(actor.identity.id, String(w.id));
      return fn(w, String(actor.identity.id), tx, new Date(actor.now).toISOString(), freshReauth(actor));
    });
  };

  app.post('/v2/privacy/export-link', async (http) => {
    const b = (http.body ?? {}) as { workspaceId?: string; format?: 'json' | 'csv'; reauthVerified?: boolean };
    return withWs(http, b.workspaceId, true, async (w, _actorId, tx, nowIso, reauthOk) => {
      const factRow = await deps.loadWorkspaceFacts(tx, w);
      const rec = await PersonalDataPort.export({
        tx,
        workspaceId: String(w.id),
        factsPayload: (factRow?.payload ?? {}) as Record<string, unknown>,
        format: b.format === 'csv' ? 'csv' : 'json',
        reauthVerified: reauthOk, // G13: server tự kiểm, bỏ qua cờ client gửi
        nowIso,
      });
      return { downloadUrl: `/v2/privacy/export/download/${rec.token}`, expiresAtIso: rec.expiresAtIso, singleUse: true };
    });
  });

  app.get('/v2/privacy/export/download/:token', async (http, res) => {
    const p = (http.params ?? {}) as { token?: string };
    const rec = exportTokens.get(String(p.token ?? ''));
    if (!rec) return res.code(404).send({ error: 'EXPORT_TOKEN_NOT_FOUND' });
    if (rec.used) return res.code(410).send({ error: 'EXPORT_LINK_ALREADY_USED' });
    if (Date.now() > Date.parse(rec.expiresAtIso)) return res.code(410).send({ error: 'EXPORT_LINK_EXPIRED' });
    rec.used = true;
    res.header('Content-Type', rec.format === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8');
    return rec.payloadText;
  });

  app.get('/v2/privacy/delete/status', async (http) => {
    const q = (http.query ?? {}) as { workspaceId?: string };
    return withWs(http, q.workspaceId, false, async (w, _a, tx) => loadDeletionState(tx, String(w.id)));
  });

  app.post('/v2/privacy/delete', async (http) => {
    const b = (http.body ?? {}) as { workspaceId?: string; mode?: 'ai_memory' | 'account_7d' | 'account_immediate'; reauthVerified?: boolean; confirmPhrase?: string };
    return withWs(http, b.workspaceId, true, async (w, actorId, tx, nowIso, reauthOk) =>
      PersonalDataPort.erase({
        tx,
        workspaceId: String(w.id),
        actorId,
        mode: b.mode ?? 'account_7d',
        reauthVerified: reauthOk, // G13: server tự kiểm, bỏ qua cờ client gửi
        confirmPhrase: b.confirmPhrase,
        nowIso,
      }),
    );
  });

  app.post('/v2/privacy/delete/cancel', async (http, res) => {
    const b = (http.body ?? {}) as { workspaceId?: string };
    return withWs(http, b.workspaceId, true, async (w, _a, tx) => {
      const wsId = String(w.id);
      const cur = await loadDeletionState(tx, wsId);
      if (cur.status !== 'frozen') {
        return res.code(409).send({ cancelled: false, message: 'Không thể hủy ở trạng thái hiện tại.' });
      }
      const next: DeletionStateRecord = { ...cur, status: 'cancelled', freezeActive: false, scheduledEraseAtIso: null };
      await persistDeletionState(tx, next);
      return next;
    });
  });

  app.get('/v2/privacy/support-access', async (http) => {
    const q = (http.query ?? {}) as { workspaceId?: string };
    return withWs(http, q.workspaceId, false, async (w, _aid, _tx, nowIso) => {
      const wsId = String(w.id);
      const cur = supportGrantsByWs.get(wsId) ?? { active: false, readOnly: true as const, expiresAtIso: null, logs: [] };
      const active = Boolean(cur.active && cur.expiresAtIso && Date.parse(nowIso) <= Date.parse(cur.expiresAtIso));
      return { workspaceId: wsId, active, readOnly: true, expiresAtIso: active ? cur.expiresAtIso : null, logs: cur.logs };
    });
  });

  app.post('/v2/privacy/support-access', async (http) => {
    const b = (http.body ?? {}) as { workspaceId?: string };
    return withWs(http, b.workspaceId, true, async (w, _aid, _tx, nowIso) => {
      const wsId = String(w.id);
      const prevLogs = supportGrantsByWs.get(wsId)?.logs ?? [];
      const expiresAtIso = new Date((Date.parse(nowIso) || Date.now()) + 86_400_000).toISOString();
      const state = { active: true, readOnly: true as const, expiresAtIso, logs: prevLogs };
      supportGrantsByWs.set(wsId, state);
      return { workspaceId: wsId, ...state };
    });
  });

  app.delete('/v2/privacy/support-access', async (http) => {
    const q = (http.query ?? {}) as { workspaceId?: string };
    return withWs(http, q.workspaceId, true, async (w) => {
      const wsId = String(w.id);
      const cur = supportGrantsByWs.get(wsId);
      if (cur) {
        cur.active = false;
        cur.expiresAtIso = null;
      }
      return { workspaceId: wsId, active: false, readOnly: true, expiresAtIso: null, logs: cur?.logs ?? [] };
    });
  });

  void randomUUID;
}
