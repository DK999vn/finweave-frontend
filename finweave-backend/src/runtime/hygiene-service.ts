import type { Tx } from './uow.ts';
import type { Actor } from './identity.ts';
import type { Envelope } from './contracts.ts';
import { token } from './crypto.ts';
import { fail } from './errors.ts';
import { object } from './finance-store.ts';
import { applyFinance } from './finance.ts';
import {
  classifyNeedTier,
  detectOutlierAndQualityIssues,
  learnMerchantCorrection,
  type HygieneEventInput,
  type HygieneScanResult,
  type MerchantAliasRule,
  type NeedTier,
} from './data-hygiene.ts';

export interface HygieneApplyAction {
  type: 'update_category' | 'learn_merchant';
  eventId?: string;
  category?: string;
  rawPattern?: string;
  canonicalName?: string;
  needTier?: NeedTier;
}

export async function loadLearnedMerchantAliases(tx: Tx, workspaceId: string): Promise<MerchantAliasRule[]> {
  const res = await tx.query(
    `SELECT id, raw_pattern, canonical_name, default_category, need_tier, learned_from_user, hit_count, updated_at
     FROM fw_commerce.merchant_aliases
     WHERE workspace_id = $1
     ORDER BY hit_count DESC, updated_at DESC`,
    [workspaceId],
  );
  return res.rows.map((r: any) => ({
    id: r.id,
    rawPattern: r.raw_pattern,
    canonicalName: r.canonical_name,
    defaultCategory: r.default_category ?? undefined,
    needTier: (r.need_tier ?? undefined) as NeedTier | undefined,
    learnedFromUser: Boolean(r.learned_from_user),
    hitCount: Number(r.hit_count ?? 1),
    updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : undefined,
  }));
}

export async function upsertLearnedMerchantAlias(
  tx: Tx,
  workspaceId: string,
  input: {
    rawPattern: string;
    canonicalName: string;
    defaultCategory?: string;
    needTier?: NeedTier;
    nowIso?: string;
  },
): Promise<{ rule: MerchantAliasRule; created: boolean }> {
  const existing = await loadLearnedMerchantAliases(tx, workspaceId);
  const { rule } = learnMerchantCorrection(existing, {
    id: token(),
    rawPattern: input.rawPattern,
    canonicalName: input.canonicalName,
    defaultCategory: input.defaultCategory,
    needTier: input.needTier,
    nowIso: input.nowIso,
  });

  const existingRow = await tx.one(
    `SELECT id FROM fw_commerce.merchant_aliases WHERE workspace_id = $1 AND raw_pattern = $2`,
    [workspaceId, rule.rawPattern],
  );

  if (existingRow) {
    const updatedRow = await tx.one(
      `UPDATE fw_commerce.merchant_aliases
       SET canonical_name = $3,
           default_category = COALESCE($4, default_category),
           need_tier = COALESCE($5, need_tier),
           learned_from_user = true,
           hit_count = hit_count + 1,
           updated_at = clock_timestamp()
       WHERE workspace_id = $1 AND id = $2
       RETURNING *`,
      [workspaceId, existingRow.id, rule.canonicalName, rule.defaultCategory ?? null, rule.needTier ?? null],
    );
    return {
      created: false,
      rule: {
        id: updatedRow!.id,
        rawPattern: updatedRow!.raw_pattern,
        canonicalName: updatedRow!.canonical_name,
        defaultCategory: updatedRow!.default_category ?? undefined,
        needTier: updatedRow!.need_tier ?? undefined,
        learnedFromUser: Boolean(updatedRow!.learned_from_user),
        hitCount: Number(updatedRow!.hit_count ?? 1),
        updatedAt: updatedRow!.updated_at ? new Date(updatedRow!.updated_at).toISOString() : undefined,
      },
    };
  }

  const inserted = await tx.one(
    `INSERT INTO fw_commerce.merchant_aliases(
       workspace_id, id, raw_pattern, canonical_name, default_category, need_tier, learned_from_user, hit_count
     ) VALUES ($1, $2, $3, $4, $5, $6, true, 1)
     RETURNING *`,
    [
      workspaceId,
      rule.id,
      rule.rawPattern,
      rule.canonicalName,
      rule.defaultCategory ?? null,
      rule.needTier ?? classifyNeedTier(rule.defaultCategory ?? '', rule.canonicalName),
    ],
  );
  return {
    created: true,
    rule: {
      id: inserted!.id,
      rawPattern: inserted!.raw_pattern,
      canonicalName: inserted!.canonical_name,
      defaultCategory: inserted!.default_category ?? undefined,
      needTier: inserted!.need_tier ?? undefined,
      learnedFromUser: true,
      hitCount: 1,
      updatedAt: inserted!.updated_at ? new Date(inserted!.updated_at).toISOString() : undefined,
    },
  };
}

function factsToHygieneEvents(factsPayload: any): { events: HygieneEventInput[]; monthlyIncomeVnd: number } {
  const events: HygieneEventInput[] = [];
  const incomeByMonth = new Map<string, number>();

  for (const raw of factsPayload?.events ?? []) {
    const p = raw.payload ?? raw;
    const amountVnd = Number(p.amount?.value ?? p.amount ?? 0);
    const kind = String(p.kind ?? 'expense');
    const date = String(p.date ?? '');
    if (kind === 'income' && (p.posting ?? 'posted') === 'posted' && !p.reversalOf && date.length >= 7) {
      const m = date.slice(0, 7);
      incomeByMonth.set(m, (incomeByMonth.get(m) ?? 0) + amountVnd);
    }
    events.push({
      id: raw.id,
      date,
      kind,
      amountVnd,
      category: String(p.category ?? 'Chưa phân loại'),
      description: String(p.description ?? ''),
      accountId: p.accountId ?? p.account ?? undefined,
      posting: p.posting ?? 'posted',
      reversalOf: p.reversalOf ?? undefined,
      reference: p.reference ?? undefined,
    });
  }

  const monthlyIncomeVnd = incomeByMonth.size > 0 ? Math.max(...incomeByMonth.values()) : 0;
  return { events, monthlyIncomeVnd };
}

export async function scanWorkspaceHygiene(
  tx: Tx,
  workspaceId: string,
  factsPayload: any,
  clockIso: string,
): Promise<HygieneScanResult & { learnedAliases: MerchantAliasRule[] }> {
  const learnedAliases = await loadLearnedMerchantAliases(tx, workspaceId);
  const { events, monthlyIncomeVnd } = factsToHygieneEvents(factsPayload);
  const scan = detectOutlierAndQualityIssues(events, {
    monthlyIncomeVnd,
    learnedRules: learnedAliases,
    clockIso,
  });
  return { ...scan, learnedAliases };
}

export async function applyWorkspaceHygiene(
  tx: Tx,
  actor: Actor,
  workspace: any,
  actions: readonly HygieneApplyAction[],
  clockIso: string,
): Promise<{
  appliedCount: number;
  auditId: string;
  undoAvailable: boolean;
  workspaceVersion: number;
  learnedAliases: MerchantAliasRule[];
}> {
  if (!Array.isArray(actions) || actions.length === 0 || actions.length > 50) {
    fail('VALIDATION', 400);
  }

  let currentWorkspaceVersion = Number(workspace.version ?? 0);
  const categoryChanges: { eventId: string; previousCategory: string; nextCategory: string }[] = [];
  const createdAliasIds: string[] = [];
  const learnedAliases: MerchantAliasRule[] = [];

  for (const act of actions) {
    if (act.type === 'update_category') {
      const eventId = String(act.eventId ?? '').trim();
      const nextCategory = String(act.category ?? '').trim().slice(0, 80);
      if (!eventId || !nextCategory) fail('VALIDATION', 400);
      const existing = await object(tx, workspace.id, 'event_heads', eventId);
      const previousCategory = String(existing.payload?.category ?? 'Chưa phân loại');
      if (previousCategory === nextCategory) continue;

      const reqEnvelope: Envelope = {
        contractVersion: '2.0.0',
        requestId: token(),
        operationId: 'updateCategory',
        workspaceId: workspace.id,
        input: { id: eventId, category: nextCategory, reason: 'AI Hygiene Cleanup' },
        mutation: {
          idempotencyKey: token(),
          expectedWorkspaceVersion: currentWorkspaceVersion,
          expectedObjectVersions: { [eventId]: existing.version },
          previewToken: null,
        },
      };
      const res = await applyFinance(tx, actor, { ...workspace, version: currentWorkspaceVersion }, reqEnvelope);
      currentWorkspaceVersion = res.version;
      categoryChanges.push({ eventId, previousCategory, nextCategory });
    } else if (act.type === 'learn_merchant') {
      const rawPattern = String(act.rawPattern ?? '').trim().slice(0, 120);
      const canonicalName = String(act.canonicalName ?? '').trim().slice(0, 120);
      if (!rawPattern || !canonicalName) fail('VALIDATION', 400);
      const { rule, created } = await upsertLearnedMerchantAlias(tx, workspace.id, {
        rawPattern,
        canonicalName,
        defaultCategory: act.category?.trim() || undefined,
        needTier: act.needTier,
        nowIso: clockIso,
      });
      if (created) createdAliasIds.push(rule.id);
      learnedAliases.push(rule);

      if (act.eventId && act.category) {
        const eventId = String(act.eventId).trim();
        const nextCategory = String(act.category).trim().slice(0, 80);
        const existing = await object(tx, workspace.id, 'event_heads', eventId);
        const previousCategory = String(existing.payload?.category ?? 'Chưa phân loại');
        if (previousCategory !== nextCategory) {
          const reqEnvelope: Envelope = {
            contractVersion: '2.0.0',
            requestId: token(),
            operationId: 'updateCategory',
            workspaceId: workspace.id,
            input: { id: eventId, category: nextCategory, reason: `AI Merchant Learn (${canonicalName})` },
            mutation: {
              idempotencyKey: token(),
              expectedWorkspaceVersion: currentWorkspaceVersion,
              expectedObjectVersions: { [eventId]: existing.version },
              previewToken: null,
            },
          };
          const res = await applyFinance(tx, actor, { ...workspace, version: currentWorkspaceVersion }, reqEnvelope);
          currentWorkspaceVersion = res.version;
          categoryChanges.push({ eventId, previousCategory, nextCategory });
        }
      }
    } else {
      fail('VALIDATION', 400);
    }
  }

  const auditId = token();
  const appliedCount = categoryChanges.length + learnedAliases.length;
  await tx.query(
    `INSERT INTO fw_ai.ai_audit_trail(
       workspace_id, id, actor_id, action_type, summary, before_snapshot, after_snapshot, pii_redacted_count
     ) VALUES ($1, $2, $3, 'hygiene_apply', $4, $5::jsonb, $6::jsonb, 0)`,
    [
      workspace.id,
      auditId,
      actor.identity.id,
      `AI Dọn sạch sổ cái (${categoryChanges.length} danh mục, ${learnedAliases.length} quy tắc thương hiệu)`,
      JSON.stringify({ categoryChanges, createdAliasIds }),
      JSON.stringify({ appliedCount, clockIso }),
    ],
  );

  return {
    appliedCount,
    auditId,
    undoAvailable: categoryChanges.length > 0 || createdAliasIds.length > 0,
    workspaceVersion: currentWorkspaceVersion,
    learnedAliases,
  };
}

export async function undoHygieneAudit(
  tx: Tx,
  actor: Actor,
  workspace: any,
  auditId: string,
): Promise<{ undone: boolean; auditId: string; revertedCount: number; workspaceVersion: number }> {
  const row = await tx.one(
    `SELECT * FROM fw_ai.ai_audit_trail WHERE workspace_id = $1 AND id = $2 FOR UPDATE`,
    [workspace.id, auditId],
  );
  if (!row) fail('NOT_FOUND', 404);
  if (row.undone_at) fail('ACTION_NOT_ALLOWED', 409);

  const before = (row.before_snapshot ?? {}) as {
    categoryChanges?: { eventId: string; previousCategory: string; nextCategory: string }[];
    createdAliasIds?: string[];
  };

  let currentWorkspaceVersion = Number(workspace.version ?? 0);
  let revertedCount = 0;

  for (const ch of [...(before.categoryChanges ?? [])].reverse()) {
    const existing = await object(tx, workspace.id, 'event_heads', ch.eventId);
    if (String(existing.payload?.category ?? '') !== ch.previousCategory) {
      const reqEnvelope: Envelope = {
        contractVersion: '2.0.0',
        requestId: token(),
        operationId: 'updateCategory',
        workspaceId: workspace.id,
        input: { id: ch.eventId, category: ch.previousCategory, reason: `Hoàn tác AI (${auditId})` },
        mutation: {
          idempotencyKey: token(),
          expectedWorkspaceVersion: currentWorkspaceVersion,
          expectedObjectVersions: { [ch.eventId]: existing.version },
          previewToken: null,
        },
      };
      const res = await applyFinance(tx, actor, { ...workspace, version: currentWorkspaceVersion }, reqEnvelope);
      currentWorkspaceVersion = res.version;
    }
    revertedCount++;
  }

  for (const aliasId of before.createdAliasIds ?? []) {
    const del = await tx.query(
      `DELETE FROM fw_commerce.merchant_aliases WHERE workspace_id = $1 AND id = $2`,
      [workspace.id, aliasId],
    );
    if ((del.rowCount ?? 0) > 0) revertedCount++;
  }

  await tx.query(
    `UPDATE fw_ai.ai_audit_trail SET undone_at = clock_timestamp() WHERE workspace_id = $1 AND id = $2`,
    [workspace.id, auditId],
  );

  return { undone: true, auditId, revertedCount, workspaceVersion: currentWorkspaceVersion };
}
