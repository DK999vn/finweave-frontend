import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Pool } from 'pg';
import { token } from './crypto.ts';
import type { Config } from './config.ts';
import type { Envelope } from './contracts.ts';
import { fail } from './errors.ts';
import type { Identity } from './identity.ts';
import { unitOfWork, type Tx } from './uow.ts';
import { authorizeWorkspace } from './workspace.ts';
import { getAiTelemetrySummary } from './ai-telemetry.ts';

export async function persistAgentTurn(
  tx: Tx,
  opts: {
    workspaceId: string;
    conversationId?: string;
    question: string;
    response: any;
    nowIso: string;
  },
): Promise<string> {
  const { workspaceId, question, response, nowIso } = opts;
  const cleanTitle = question.replace(/\s+/g, ' ').trim().slice(0, 80) || 'Cuộc trò chuyện FinWeave';
  let convId = opts.conversationId?.trim().slice(0, 80) || '';

  if (convId) {
    const existing = await tx.one(
      "SELECT id, payload FROM fw_assistant.conversations WHERE workspace_id=$1 AND id=$2 AND COALESCE((payload->>'deleted')::boolean, false)=false FOR UPDATE",
      [workspaceId, convId],
    );
    if (existing) {
      const nextPayload = {
        ...(existing.payload && typeof existing.payload === 'object' ? existing.payload : {}),
        id: convId,
        version: Number(existing.payload?.version ?? 1) + 1,
        updatedAt: nowIso,
      };
      await tx.query('UPDATE fw_assistant.conversations SET payload=$3::jsonb WHERE workspace_id=$1 AND id=$2', [
        workspaceId,
        convId,
        JSON.stringify(nextPayload),
      ]);
    } else {
      convId = '';
    }
  }

  if (!convId) {
    convId = `conv-${token()}`;
    const convPayload = {
      id: convId,
      version: 1,
      title: cleanTitle,
      createdAt: nowIso,
      updatedAt: nowIso,
      lastContext: null,
    };
    await tx.query('INSERT INTO fw_assistant.conversations(workspace_id, id, payload) VALUES ($1, $2, $3::jsonb)', [
      workspaceId,
      convId,
      JSON.stringify(convPayload),
    ]);
  }

  const msgId = `msg-${token()}`;
  const msgPayload = {
    id: msgId,
    kind: 'agent_turn',
    prompt: question.slice(0, 1200),
    response,
    createdAt: nowIso,
  };
  await tx.query(
    'INSERT INTO fw_assistant.messages(workspace_id, id, conversation_id, payload) VALUES ($1, $2, $3, $4::jsonb)',
    [workspaceId, msgId, convId, JSON.stringify(msgPayload)],
  );
  return convId;
}

export function registerAiConversationRoutes(
  app: FastifyInstance,
  deps: {
    config: Config;
    pool: Pool;
    identity: Identity;
    endpointEnvelope: (mut: boolean) => Envelope;
    ownedWorkspaceIds: (tx: Tx, subjectId: string) => Promise<string[]>;
  },
) {
  const { config, pool, identity, endpointEnvelope, ownedWorkspaceIds } = deps;

  const assertUserOrigin = (http: FastifyRequest, allowUndefinedOrigin = true) => {
    if (config.profile !== 'user') fail('FORBIDDEN', 403);
    if (http.headers.origin !== undefined && http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    if (!allowUndefinedOrigin && http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
  };

  app.get('/v2/ai/conversations', async (http) => {
    assertUserOrigin(http);
    const reqWs = String((http.query as any)?.workspaceId ?? '').trim();
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(false), http);
      const wsId = reqWs || (await ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      const r = await tx.query(
        "SELECT id, payload FROM fw_assistant.conversations WHERE workspace_id=$1 AND COALESCE((payload->>'deleted')::boolean, false)=false ORDER BY COALESCE(payload->>'updatedAt', payload->>'createdAt', '') DESC LIMIT 50",
        [w.id],
      );
      return {
        conversations: r.rows.map((row: any) => ({
          id: String(row.id),
          version: Number(row.payload?.version ?? 1),
          title: String(row.payload?.title ?? 'Cuộc trò chuyện'),
          createdAt: String(row.payload?.createdAt ?? ''),
          updatedAt: String(row.payload?.updatedAt ?? row.payload?.createdAt ?? ''),
        })),
      };
    });
  });

  app.get('/v2/ai/conversations/:id/messages', async (http) => {
    assertUserOrigin(http);
    const convId = String((http.params as any)?.id ?? '').trim();
    const reqWs = String((http.query as any)?.workspaceId ?? '').trim();
    if (!convId) fail('BAD_REQUEST', 400);
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(false), http);
      const wsId = reqWs || (await ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      const r = await tx.query(
        'SELECT id, payload FROM fw_assistant.messages WHERE workspace_id=$1 AND conversation_id=$2 ORDER BY sequence ASC LIMIT 100',
        [w.id, convId],
      );
      return {
        messages: r.rows.map((row: any) => {
          const p = row.payload ?? {};
          return {
            id: String(row.id),
            prompt: String(p.prompt ?? p.text ?? ''),
            text: String(p.response?.narrative ?? p.result?.text ?? ''),
            createdAt: String(p.createdAt ?? p.context?.capturedAt ?? ''),
            ...(p.response ? { response: p.response } : {}),
          };
        }),
      };
    });
  });

  app.patch('/v2/ai/conversations/:id', async (http) => {
    assertUserOrigin(http, false);
    const convId = String((http.params as any)?.id ?? '').trim();
    const body = (http.body ?? {}) as { workspaceId?: string; title?: string };
    const title = String(body?.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!convId || !title) fail('BAD_REQUEST', 400);
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const wsId = String(body?.workspaceId ?? '').trim() || (await ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      const existing = await tx.one(
        'SELECT payload FROM fw_assistant.conversations WHERE workspace_id=$1 AND id=$2 FOR UPDATE',
        [w.id, convId],
      );
      if (!existing) fail('NOT_FOUND', 404);
      const next = {
        ...(existing.payload ?? {}),
        title,
        version: Number(existing.payload?.version ?? 1) + 1,
        updatedAt: new Date(actor.now).toISOString(),
      };
      await tx.query('UPDATE fw_assistant.conversations SET payload=$3::jsonb WHERE workspace_id=$1 AND id=$2', [
        w.id,
        convId,
        JSON.stringify(next),
      ]);
      return { updated: true, id: convId, title };
    });
  });

  app.delete('/v2/ai/conversations/:id', async (http) => {
    assertUserOrigin(http, false);
    const convId = String((http.params as any)?.id ?? '').trim();
    const body = (http.body ?? {}) as { workspaceId?: string };
    const reqWs = String((http.query as any)?.workspaceId ?? body?.workspaceId ?? '').trim();
    if (!convId) fail('BAD_REQUEST', 400);
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const wsId = reqWs || (await ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      await tx.query(
        'UPDATE fw_assistant.conversations SET payload = payload || $3::jsonb WHERE workspace_id=$1 AND id=$2',
        [w.id, convId, JSON.stringify({ deleted: true, deletedAt: new Date(actor.now).toISOString() })],
      );
      return { deleted: true, id: convId };
    });
  });

  app.get('/v2/ai/health', async (http) => {
    assertUserOrigin(http);
    await unitOfWork(pool, async (tx) => {
      await identity.actor(tx, endpointEnvelope(false), http);
    });
    return { ok: true, telemetry: getAiTelemetrySummary() };
  });
}
