import { randomBytes, randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { executeRightToBeForgotten, exportWorkspaceDataBundle } from './data-governance.ts';
import { fail } from './errors.ts';
import { unitOfWork, type Tx } from './uow.ts';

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
      return getWorkspaceDeletionState(params.workspaceId);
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
      deletionStatesByWs.set(params.workspaceId, rec);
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
    deletionStatesByWs.set(params.workspaceId, rec);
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
  const env = (mutate: boolean) => ({ mutate, actorRequired: true });
  const withWs = async <T>(http: FastifyRequest, wsInput: string | undefined, mutate: boolean, fn: (w: any, actorId: string, tx: Tx, nowIso: string) => Promise<T>) => {
    if (deps.config.profile !== 'user' || (http.headers.origin !== undefined && http.headers.origin !== deps.config.origin)) fail('FORBIDDEN', 403);
    return unitOfWork(deps.pool, async (tx) => {
      const actor = await deps.identity.actor(tx, env(mutate), http);
      const wsId = (wsInput ?? '').trim() || (await deps.ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await deps.authorizeWorkspace(tx, actor, { ...env(false), workspaceId: wsId });
      await tx.context(actor.identity.id, String(w.id));
      return fn(w, String(actor.identity.id), tx, new Date(actor.now).toISOString());
    });
  };

  app.post('/v2/privacy/export-link', async (http) => {
    const b = (http.body ?? {}) as { workspaceId?: string; format?: 'json' | 'csv'; reauthVerified?: boolean };
    return withWs(http, b.workspaceId, true, async (w, _actorId, tx, nowIso) => {
      const factRow = await deps.loadWorkspaceFacts(tx, w);
      const rec = await PersonalDataPort.export({
        tx,
        workspaceId: String(w.id),
        factsPayload: (factRow?.payload ?? {}) as Record<string, unknown>,
        format: b.format === 'csv' ? 'csv' : 'json',
        reauthVerified: Boolean(b.reauthVerified),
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
    return withWs(http, q.workspaceId, false, async (w) => getWorkspaceDeletionState(String(w.id)));
  });

  app.post('/v2/privacy/delete', async (http) => {
    const b = (http.body ?? {}) as { workspaceId?: string; mode?: 'ai_memory' | 'account_7d' | 'account_immediate'; reauthVerified?: boolean; confirmPhrase?: string };
    return withWs(http, b.workspaceId, true, async (w, actorId, tx, nowIso) =>
      PersonalDataPort.erase({
        tx,
        workspaceId: String(w.id),
        actorId,
        mode: b.mode ?? 'account_7d',
        reauthVerified: Boolean(b.reauthVerified),
        confirmPhrase: b.confirmPhrase,
        nowIso,
      }),
    );
  });

  app.post('/v2/privacy/delete/cancel', async (http, res) => {
    const b = (http.body ?? {}) as { workspaceId?: string };
    return withWs(http, b.workspaceId, true, async (w) => {
      const wsId = String(w.id);
      const cur = getWorkspaceDeletionState(wsId);
      if (cur.status !== 'frozen') {
        return res.code(409).send({ cancelled: false, message: 'Không thể hủy ở trạng thái hiện tại.' });
      }
      const next: DeletionStateRecord = { ...cur, status: 'cancelled', freezeActive: false, scheduledEraseAtIso: null };
      deletionStatesByWs.set(wsId, next);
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
