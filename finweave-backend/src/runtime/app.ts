import { aiProviderKey } from './openrouter-bridge.ts';
import { runAiTurnWithQuota } from './ai-quota.ts';
import { geminiConversation, type ConversationModel } from './conversation-model.ts';
import { goldQuote, marketCollector } from './market-data.ts';
import Fastify from 'fastify';
import type { FastifyRequest } from 'fastify';
import { Pool } from 'pg';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { ipBucket } from './client-ip.ts';
import { registerEdgeAuth } from './edge-auth.ts';
import { registerAuthResendRoute } from './auth-resend.ts';
import { tmpdir } from 'node:os';
import { hybridRetrieveMemory, indexWorkspaceMemory, searchKnowledgeBase, syncKnowledgeBaseToDb } from './ai-rag.ts';
import {
  getAgentWallet,
  prepareBillOrCheckout,
  processBankWebhook,
  saveAgentWallet,
  settlePaymentIntent,
  verifyBankWebhookAuth,
  type BankWebhookPayload,
  vnMonth,
} from './agent-wallet.ts';
import { AGENT_PAYMENTS_ENABLED } from './product-scope.ts';
import { requireTurnstile } from './turnstile.ts';
import {
  executeRightToBeForgotten,
  exportWorkspaceDataBundle,
  getGovernanceOverview,
  hasConsentPurpose,
  isReadOnlyAiPermission,
  updateAiPermissionTier,
  updateDataConsents,
  type AiPermissionTier,
  type ConsentPurpose,
} from './data-governance.ts';
import { dirname, resolve } from 'node:path';
import type { Config } from './config.ts';
import { parse, reply, contract, revision, validator, type Envelope } from './contracts.ts';

import { Identity, sessionCookies } from './identity.ts';
import { digest, hashPassword, open, seal, token } from './crypto.ts';
import { issueWebAuthnChallengeDb, consumeWebAuthnChallengeDb, loadPasskeys, savePasskeys, syntheticCredentialId, verifyWebAuthnRegistration, verifyWebAuthnAssertion } from './webauthn.ts';
import { unitOfWork, safeSubquery } from './uow.ts';
import { ApiError, fail } from './errors.ts';
import { workspaceOperation, authorizeWorkspace } from './workspace.ts';
import { postGeminiChat } from './gemini-chain.ts';
import { object, eventRevision, group, opening, history } from './finance-store.ts';
import { posting } from '../engine/posting.ts';
import { decodeScreenshot, recognizeScreenshot, type OcrResult } from './screenshot-ocr.ts';
import { deviceOperation, renewCollector } from './devices.ts';
import { opsOperation } from './ops.ts';
import { sessionOperation, redeemRecovery } from './sessions.ts';
import type { Delivery } from './replay.ts';
import { financeOperations, financeOperation } from './finance.ts';
import { sourceOperations, sourceOperation, collectorOperation } from './sources.ts';
import { businessOperations, businessOperation } from './business.ts';
import { importOperations, importOperation } from './imports.ts';
import { EngineInputError } from '../engine/exact.ts';
import { businessRevision } from './business-contract.ts';
import { assistantOperations, assistantOperation, prepareConversation, type PreparedConversation } from './assistant.ts';
import { opsBusinessOperations, opsBusinessOperation } from './ops-business.ts';
import { opsRevision } from './ops-contract.ts';
import { safeEvent, type SafeEvent } from './telemetry.ts';
import { screenshotOperations } from './screenshot-contract.ts';
import { screenshotOperation, type ScreenshotRecognizer } from './screenshots.ts';
import {
  isSandboxEnabled,
  normalizeSandboxConsents,
  normalizeSandboxScenario,
  SANDBOX_ABSOLUTE_TTL_MS,
  SANDBOX_GLOBAL_RATE_LIMIT,
  SANDBOX_GLOBAL_RATE_WINDOW_S,
  SANDBOX_IDLE_TTL_MS,
  SANDBOX_IP_RATE_LIMIT,
  SANDBOX_IP_RATE_WINDOW_S,
  seedSandboxWorkspace,
} from './sandbox.ts';
export interface MailSink { send(mail: NonNullable<Delivery['mail']>): Promise<void>; }
export const userOperations = ['registerIdentity', 'signIn', 'verifyIdentityChallenge', 'verifyNativeIdentityChallenge', 'requestPasswordReset', 'resetIdentityPassword', 'getSession', 'listSessions', 'signOut', 'revokeSession', 'renewSession', 'renewNativeSession', 'requestOwnerReauthentication', 'verifyOwnerReauthentication', 'rotateOwnerRecoveryCodes', 'redeemOwnerRecoveryCode', 'listWorkspaces', 'createWorkspace', 'getWorkspace', 'listAccounts', 'getAccount', 'createAccount', 'archiveAccount', 'getCommandOutcome', 'requestDeviceEnrollment', 'registerDevice', 'listDevices', 'revokeDevice', 'requestCollectorCredentialChallenge', 'issueCollectorCredential', 'renewCollectorCredential'];
// Thao tác chỉ dành cho app Android (đăng nhập native, thiết bị collector); tắt ở production (P0-11, G-17).
// listDevices/revokeDevice vẫn mở vì web dùng để xem và thu hồi thiết bị cũ.
export const nativeOnlyOperations = ['verifyNativeIdentityChallenge', 'renewNativeSession', 'requestDeviceEnrollment', 'registerDevice', 'requestCollectorCredentialChallenge', 'issueCollectorCredential', 'renewCollectorCredential', 'ingestNotifications', 'reconcileReceipts'];
export const opsOperations = ['adminSignIn', 'adminSignOut', 'adminReauthenticate', ...opsBusinessOperations];
userOperations.push(...financeOperations);
userOperations.push(...sourceOperations);
userOperations.push(...businessOperations, ...importOperations);
userOperations.push(...assistantOperations);
userOperations.push(...screenshotOperations);
import { ownedWorkspaceIds } from './workspace.ts';
import { tryHandleChatAnalytics } from './ai-analytics.ts';
import { tryHandleWebSafetyFastpath } from './ai-web-safety.ts';
import { registerAiProactiveRoutes, runProactiveTick, tryHandleProactiveRadarFastpath } from './ai-proactive.ts';
import { executeGatedToolRequest, registerAiAgentGatewayRoutes } from './ai-agent-gateway.ts';
import { registerAiMultiStepPlanRoutes, tryHandleMultiStepPlanFastpath } from './ai-multi-step-plan.ts';
import { registerAiFinancialAdvisorRoutes, tryHandleFinancialAdvisorFastpath } from './ai-financial-advisor.ts';
import { tryHandleShoppingAdvisor } from './shopping-advisor.ts';
import { registerAiChatStreamRoutes } from './ai-chat-stream.ts';
import { registerAiVoiceTtsRoutes } from './ai-voice-tts.ts';
import { registerDataProcessorRoutes } from './data-processors.ts';
import { registerAiPiiShieldRoutes } from './ai-pii-shield.ts';
import { registerAiGovernanceExtendedRoutes } from './ai-content-policy.ts';
import { registerPersonalDataPortRoutes } from './personal-data-port.ts';
import { registerAdminAccessAndSloRoutes } from './admin-access-slo.ts';
import { registerAdminGovernanceRoutes } from './admin-governance.ts';
import { registerAdminApprovalAndFlagRoutes } from './admin-approvals.ts';
import { facts as loadWorkspaceFacts } from './business.ts';
import {
  executeConfirmedToolCall,
  loadPlanAimWorkbookRecord,
  runAiAgentOrchestrator,
  savePlanAimWorkbookRecord,
  type AiToolName,
} from './ai-function-calling.ts';
import { checkProposalFreshness, tryHandleNaturalRecording } from './ai-natural-record.ts';
import { tryHandleLedgerQa } from './ai-qa-engine.ts';
import { tryHandleTwoStepIntentRouting } from './ai-intent-router.ts';
import { persistAgentTurn, registerAiConversationRoutes } from './ai-conversations.ts';
import { resolveFollowUpUtterance } from './ai-followup.ts';
import {
  buildWorkbookFromLedger,
  evaluateWorkbookFormulas,
  type PlanAimWorkbook,
} from './ai-planning-engine.ts';
import {
  applyWorkspaceHygiene,
  scanWorkspaceHygiene,
  undoHygieneAudit,
  upsertLearnedMerchantAlias,
  type HygieneApplyAction,
} from './hygiene-service.ts';
import type { NeedTier } from './data-hygiene.ts';
import { computeProactiveBriefing } from './ai-briefing.ts';
import { transcribeAudioWithGemini } from './ai-voice.ts';
import { readBuildInfo } from './version.ts';
import {
  DEFAULT_OPPORTUNISTIC_SWEEP_INTERVAL_MS,
  runInternalTick,
  verifyCronSecret,
  type InlineWorkerRunners,
} from './internal-tick.ts';
import { expireAuthArtifacts } from './retention.ts';
import {
  buildHttpLogEntry,
  classifyOperationClass,
  hashWorkspaceId,
  type OperationClass,
  type StructuredLogEntry,
} from './logger.ts';

export async function buildApp(config: Config, pool: Pool, mail: MailSink, telemetry: (event: SafeEvent) => void = () => { }, ports: { recognizeScreenshot?: ScreenshotRecognizer; converse?: ConversationModel; inlineWorkers?: InlineWorkerRunners; cronSecret?: string; onLog?: (entry: StructuredLogEntry) => void; sandboxLimits?: { ipLimit?: number; ipWindowS?: number; globalLimit?: number; globalWindowS?: number } } = {}) {
  if (!['user', 'ops'].includes(config.profile)) throw Error('WORKER_HAS_NO_PUBLIC_HTTP');
  const app = Fastify({ logger: false, bodyLimit: 256 * 1024, trustProxy: false, requestTimeout: 30000 });
  registerEdgeAuth(app, config.edgeSecrets); // P1-10 (G-D-05): production chỉ nhận request qua gateway, trừ /health
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body: string, done) => {
    (req as any).rawBody = body;
    try {
      done(null, body ? JSON.parse(body) : {});
    } catch (err: any) {
      err.statusCode = 400;
      done(err, undefined);
    }
  });
  const httpRequestsTotal: Record<string, number> = {};
  app.addHook('onResponse', async (req, res) => {
    const ev = safeEvent(config.profile, res.statusCode, res.elapsedTime);
    const key = `${ev.profile}|${ev.statusClass}|${ev.latencyBucket}`;
    httpRequestsTotal[key] = (httpRequestsTotal[key] ?? 0) + 1;
    telemetry(ev);
    if (ports.onLog) {
      const meta = (req as any).fwLogMeta as
        | { requestId?: unknown; operationId?: unknown; opClass?: OperationClass; workspaceId?: string | null }
        | undefined;
      const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : undefined;
      const operationId = meta?.operationId ?? body?.operationId ?? req.routeOptions?.url ?? 'http';
      const opClass =
        meta?.opClass ??
        classifyOperationClass(String(operationId), Boolean(body?.mutation), req.url);
      const workspaceId = meta?.workspaceId ?? (typeof body?.workspaceId === 'string' ? body.workspaceId : null);
      ports.onLog(
        buildHttpLogEntry({
          requestId: meta?.requestId ?? body?.requestId,
          operationId,
          opClass,
          profile: config.profile as 'user' | 'ops',
          status: res.statusCode,
          durationMs: res.elapsedTime,
          workspaceHash: hashWorkspaceId(config.pepper, workspaceId),
        }),
      );
    }
  });
  let businessPool: Pool | undefined;
  if (config.profile === 'ops') {
    if (!config.opsBusinessDatabaseUrl) throw Error('OPS_BUSINESS_POOL_REQUIRED');
    businessPool = new Pool({ connectionString: config.opsBusinessDatabaseUrl, max: 4, connectionTimeoutMillis: 5000 });
    businessPool.on('error', () => telemetry(safeEvent('ops', 503, 0)));
    try {
      const authRole = (await pool.query(`SELECT r.rolsuper,r.rolbypassrls,r.rolcreaterole,r.rolcreatedb,r.rolreplication,pg_has_role(current_user,'fw_runtime_ops','member') AS member,pg_has_role(current_user,'fw_runtime_user','member') AS owner,pg_has_role(current_user,'fw_runtime_ops_business','member') AS business FROM pg_roles r WHERE rolname=current_user`)).rows[0];
      if (!authRole?.member || authRole.rolsuper || authRole.rolbypassrls || authRole.rolcreaterole || authRole.rolcreatedb || authRole.rolreplication || authRole.owner || authRole.business) throw Error('OPS_AUTH_CAPABILITY_MISMATCH');
      const role = (await businessPool.query(`SELECT r.rolsuper,r.rolbypassrls,r.rolcreaterole,r.rolcreatedb,r.rolreplication,pg_has_role(current_user,'fw_runtime_ops_business','member') AS member,pg_has_role(current_user,'fw_runtime_ops','member') AS auth,pg_has_role(current_user,'fw_runtime_user','member') AS owner FROM pg_roles r WHERE rolname=current_user`)).rows[0];
      if (!role?.member || role.rolsuper || role.rolbypassrls || role.rolcreaterole || role.rolcreatedb || role.rolreplication || role.auth || role.owner) throw Error('OPS_BUSINESS_CAPABILITY_MISMATCH');
      for (const candidate of [pool, businessPool]) {
        const extra = (await candidate.query(`SELECT EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN('fw_runtime_ingestion','fw_runtime_market','fw_runtime_forecast','fw_runtime_agent','fw_runtime_retention') AND pg_has_role(current_user,oid,'member')) AS worker,has_schema_privilege(current_user,'fw_finance','USAGE') AS finance,has_schema_privilege(current_user,'fw_ops','CREATE') AS ddl`)).rows[0];
        if (extra.worker || extra.finance || extra.ddl) throw Error('OPS_EXTRA_CAPABILITY_DENIED');
      }
    } catch (e) { await businessPool.end(); throw e; }
    app.addHook('onClose', async () => { await businessPool!.end(); });
  }
  const prices = marketCollector();
  let lastSweepAt = Date.now();
  const sweepIntervalMs = ports.inlineWorkers?.opportunisticSweepIntervalMs ?? DEFAULT_OPPORTUNISTIC_SWEEP_INTERVAL_MS;
  let cachedOpsMeta: { at: number; data: any } | null = null;
  const runtimeStateDir = process.env.FW_SECRET_FILE ? dirname(process.env.FW_SECRET_FILE) : tmpdir();
  const dummy = await hashPassword('Synthetic dummy password only!'),
    sandboxDummyPassword = await hashPassword(token() + 'Aa1!'),
    identity = new Identity(config, dummy);
  const endpointEnvelope = (mutation: boolean): Envelope => ({ contractVersion: '2.0.0', requestId: 'endpoint-auth', operationId: 'getSession', workspaceId: null, input: {}, mutation: mutation ? { idempotencyKey: 'endpoint-auth', expectedWorkspaceVersion: null, expectedObjectVersions: {}, previewToken: null } : null });
  app.options('*', async (req, res) => {
    if (req.headers.origin === config.origin) {
      res.header('Access-Control-Allow-Origin', config.origin)
        .header('Access-Control-Allow-Credentials', 'true')
        .header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        .header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-FW-Contract-Revision, X-FW-Client, X-FW-CSRF, X-FW-Workspace, X-FW-Turnstile, X-Webhook-Signature, X-SePay-Signature, X-Casso-Signature');
    }
    return res.code(204).send();
  });
  const buildInfo = await readBuildInfo();
  app.get('/version', async () => buildInfo);
  // /health stays DB-free so external 5-minute uptime checks never wake Neon from sleep.
  app.get('/health', async () => ({ healthy: true, profile: config.profile }));
  app.get('/ready', async (_req, res) => {
    try {
      const r = await pool.query('SELECT * FROM fw_control.read_state()');
      const ready = Boolean(r.rows[0] && !r.rows[0].locked && !r.rows[0].maintenance);
      if (!ready) return res.code(503).send({ ready: false, healthy: false, profile: config.profile });
      return { ready: true, healthy: true, profile: config.profile };
    } catch {
      return res.code(503).send({ ready: false, healthy: false, profile: config.profile });
    }
  });
  app.post('/internal/tick', async (req, res) => {
    const auth = verifyCronSecret(req.headers['x-fw-cron-secret'], ports.cronSecret ?? process.env.CRON_SECRET);
    if (!auth.ok) {
      return res.code(auth.status).send({ ok: false, error: auth.code });
    }
    return runInternalTick(pool, config.profile as 'user' | 'ops', {
      ...ports.inlineWorkers,
      runProactive: ports.inlineWorkers?.runProactive ?? (() => runProactiveTick(pool)),
    });
  });
  app.get('/metrics', async (_req, res) => {
    let dbHealthy = 0;
    try { const r = await pool.query('SELECT * FROM fw_control.read_state()'); dbHealthy = !r.rows[0].locked && !r.rows[0].maintenance ? 1 : 0; } catch { dbHealthy = 0; }
    const lines = [
      '# HELP finweave_up FinWeave backend process availability (1 = up)',
      '# TYPE finweave_up gauge',
      'finweave_up 1',
      '# HELP finweave_db_healthy PostgreSQL readiness state (1 = healthy, 0 = unhealthy)',
      '# TYPE finweave_db_healthy gauge',
      `finweave_db_healthy ${dbHealthy}`,
      '# HELP finweave_process_uptime_seconds Process uptime in seconds',
      '# TYPE finweave_process_uptime_seconds gauge',
      `finweave_process_uptime_seconds ${Math.floor(process.uptime())}`,
      '# HELP finweave_process_resident_memory_bytes Resident set size memory in bytes',
      '# TYPE finweave_process_resident_memory_bytes gauge',
      `finweave_process_resident_memory_bytes ${process.memoryUsage().rss}`,
      '# HELP finweave_http_requests_total Total HTTP responses grouped by profile, status_class, and latency_bucket',
      '# TYPE finweave_http_requests_total counter',
    ];
    for (const [key, count] of Object.entries(httpRequestsTotal)) {
      const [profile, statusClass, latencyBucket] = key.split('|');
      lines.push(`finweave_http_requests_total{profile="${profile}",status_class="${statusClass}",latency_bucket="${latencyBucket}"} ${count}`);
    }
    if (config.profile === 'ops') {
      const now = Date.now();
      let metaData = cachedOpsMeta && (now - cachedOpsMeta.at < 15000) ? cachedOpsMeta.data : null;
      if (!metaData) {
        try {
          const r = await (businessPool ?? pool).query('SELECT fw_ops.metadata() AS data');
          metaData = r.rows[0]?.data;
          if (metaData) cachedOpsMeta = { at: now, data: metaData };
        } catch { }
      }
      if (metaData) {
        const jobCounts: Record<string, number> = {};
        const errorCounts: Record<string, number> = {};
        for (const j of metaData.jobs || []) {
          const type = ['agent', 'forecast', 'price_refresh', 'ingestion', 'import', 'sync'].includes(j.type) ? j.type : 'sync';
          const state = ['queued', 'running', 'succeeded', 'failed', 'cancelled', 'paused'].includes(j.state) ? j.state : 'queued';
          const k = `${type}|${state}`;
          jobCounts[k] = (jobCounts[k] || 0) + 1;
          if (j.errorCode) {
            const ek = `${type}|${j.errorCode}`;
            errorCounts[ek] = (errorCounts[ek] || 0) + 1;
          }
        }
        lines.push('# HELP finweave_jobs Async and AI worker jobs by type and state');
        lines.push('# TYPE finweave_jobs gauge');
        for (const [k, count] of Object.entries(jobCounts)) {
          const [t, s] = k.split('|');
          lines.push(`finweave_jobs{type="${t}",state="${s}"} ${count}`);
        }
        if (Object.keys(errorCounts).length > 0) {
          lines.push('# HELP finweave_job_errors Job error occurrences by type and error code');
          lines.push('# TYPE finweave_job_errors gauge');
          for (const [k, count] of Object.entries(errorCounts)) {
            const [t, err] = k.split('|');
            lines.push(`finweave_job_errors{type="${t}",error_code="${err}"} ${count}`);
          }
        }
        if (metaData.quotas && metaData.quotas.length > 0) {
          lines.push('# HELP finweave_provider_quota_used Provider requests used in current window');
          lines.push('# TYPE finweave_provider_quota_used gauge');
          lines.push('# HELP finweave_provider_quota_limit Provider request hard limit');
          lines.push('# TYPE finweave_provider_quota_limit gauge');
          lines.push('# HELP finweave_provider_quota_cooldown Provider quota in cooldown state (1 = yes, 0 = no)');
          lines.push('# TYPE finweave_provider_quota_cooldown gauge');
          for (const q of metaData.quotas) {
            const p = q.name?.includes('Gemini') ? 'gemini' : q.id ? 'provider' : 'general';
            lines.push(`finweave_provider_quota_used{provider="${p}"} ${q.used || 0}`);
            lines.push(`finweave_provider_quota_limit{provider="${p}"} ${q.limit || 0}`);
            const cd = q.cooldownUntil && Date.parse(q.cooldownUntil) > now ? 1 : 0;
            lines.push(`finweave_provider_quota_cooldown{provider="${p}"} ${cd}`);
          }
        }
      }
    }
    return res.header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8').send(lines.join('\n') + '\n');
  });
  app.get('/v2/market/gold', async (req, res) => { const q = req.query as any; try { return await goldQuote(String(q?.brand ?? 'PNJ'), String(q?.product ?? 'ring'), String(q?.zone ?? '00')); } catch { return res.code(503).send({ message: 'Chưa lấy được bảng giá chính thức cho sản phẩm này.' }); } });
  app.get('/v2/market/stock', async (req, res) => { const symbol = String((req.query as any)?.symbol ?? '').toUpperCase(); if (!/^[A-Z0-9]{3,5}$/.test(symbol)) return res.code(400).send({ message: 'Mã cổ phiếu không hợp lệ.' }); try { const { stockQuotes } = await import('./market-data.ts'); const quote = (await stockQuotes([symbol]))[0]; if (!quote) return res.code(404).send({ message: 'Chưa có báo giá mã này.' }); return quote; } catch { return res.code(503).send({ message: 'Chưa lấy được dữ liệu VNDIRECT.' }); } });
  app.get('/v2/market/live', async () => prices.refresh());
  app.get('/v2/tag-rules', async (http) => {
    if (config.profile !== 'user' || (http.headers.origin !== undefined && http.headers.origin !== config.origin)) fail('FORBIDDEN', 403);
    const { actor, sealed } = await unitOfWork(pool, async tx => {
      const a = await identity.actor(tx, endpointEnvelope(false), http);
      const row = await tx.one(
        "SELECT body FROM fw_auth.replays WHERE scope=$1 AND operation='tag_rules' AND key='v1'",
        ['tag-rules:' + a.identity.id],
      );
      return { actor: a, sealed: typeof row?.body === 'string' ? row.body : null };
    });
    if (sealed) {
      try {
        const parsed = open<unknown[]>(config.replayKey, sealed, 'tag-rules:' + actor.identity.id);
        return { rules: Array.isArray(parsed) ? parsed : [] };
      } catch {
        // Bản mã hóa hỏng: trả như chưa có quy tắc (G29: không còn bản rõ trên đĩa để đọc thay)
      }
    }
    return { rules: null };
  });
  app.put('/v2/tag-rules', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const { rules } = await unitOfWork(pool, async tx => {
      const a = await identity.actor(tx, endpointEnvelope(true), http);
      const body = http.body as { rules?: unknown[] };
      if (!Array.isArray(body?.rules)) fail('BAD_REQUEST', 400);
      const nextRules = body.rules.slice(0, 200);
      const sealed = seal(config.replayKey, nextRules, 'tag-rules:' + a.identity.id);
      const dig = digest(config.pepper, 'tag-rules', sealed);
      await tx.query(
        "INSERT INTO fw_auth.replays(scope,operation,key,digest,body,expires_at) VALUES($1,'tag_rules','v1',$2,$3,'9999-12-31T23:59:59.000Z') ON CONFLICT(scope,operation,key) DO UPDATE SET digest=excluded.digest,body=excluded.body,expires_at=excluded.expires_at",
        ['tag-rules:' + a.identity.id, dig, sealed],
      );
      return { actor: a, rules: nextRules };
    });
    // G29: chỉ lưu bản mã hóa trong Postgres (fw_auth.replays), không ghi bản rõ ra đĩa.
    return { saved: true, count: rules.length };
  });
  const formatGeminiEngineLabel = (model: string) =>
    model
      .split('-')
      .filter((part) => part !== 'preview')
      .map((part) => (part === 'gemini' ? 'Gemini' : part === 'flash' ? 'Flash' : part === 'lite' ? 'Lite' : part === 'latest' ? 'Latest' : part))
      .join(' ');
  const runMeteredAiTurn = <T>(http: FastifyRequest, endpoint: string, work: () => Promise<T>) =>
    runAiTurnWithQuota(pool, endpoint, async (tx) => (await identity.actor(tx, endpointEnvelope(true), http)).identity, work);
  app.post('/v2/ai/chat', async (http, res) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    await unitOfWork(pool, async tx => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const limited = await identity.rate(tx, 'ai-proxy:' + actor.identity.id, 10, 60);
      if (limited) throw limited;
      return actor.identity.id;
    });
    const body = http.body as { question?: string; groundedContext?: string };
    if (!String(body?.question || '').trim()) fail('BAD_REQUEST', 400);
    return runMeteredAiTurn(http, 'chat', async () => {
    const question = String(body?.question || '').trim().slice(0, 2000);
    const groundedContext = String(body?.groundedContext || '').trim().slice(0, 6000);
    if (!question) fail('BAD_REQUEST', 400);
    const key = aiProviderKey();
    if (!key) return res.code(200).send({ available: false, message: 'Server chưa cấu hình khóa AI (OPENROUTER_API_KEY hoặc GEMINI_API_KEY)' });
    const prompt = `Bạn là Cố vấn Tài chính Cá nhân FinWeave. Chỉ dùng đúng số liệu dưới đây (không bịa số), trả lời súc tích tiếng Việt theo 3 phần: (1) Chẩn đoán nhanh, (2) Phân tích rủi ro/cơ hội, (3) Khuyến nghị cụ thể.\n\nDỮ LIỆU SỔ SÁCH:\n${groundedContext}\n\nCÂU HỎI:\n${question}`;
    const hit = await postGeminiChat({
      key,
      kind: 'chat',
      task: 'chat',
      attemptTimeoutMs: 8000,
      deadline: Date.now() + 22_000,
      body: () => ({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.25, maxOutputTokens: 700 },
      }),
    });
    if (hit) {
      const json: any = await hit.res.json().catch(() => null);
      const text = String(json?.candidates?.[0]?.content?.parts?.[0]?.text || '').trim();
      if (text) return { available: true, text, engine: `${formatGeminiEngineLabel(hit.model)} (Server Proxy)`, model: hit.model };
    }
    return res.code(502).send({ available: false, upstreamStatus: 502, message: 'Upstream Gemini API unavailable' });
    });
  });
  app.post('/v2/ai/agent', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = (http.body ?? {}) as {
      workspaceId?: string;
      question?: string;
      conversationId?: string;
      history?: { role?: string; content?: string }[];
      selectedContext?: {
        route?: string;
        selected?: { type: string; id: string } | null;
        period?: { start: string; end: string };
      };
      editStep?: {
        baseTurnId?: string;
        stepNo: number;
        instruction: string;
        baseQuestion?: string;
        priorSteps?: any[];
      };
    };
    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    const requestedWs = typeof body?.workspaceId === 'string' ? body.workspaceId.trim() : '';
    if (!question) fail('VALIDATION', 400);
    const history = Array.isArray(body?.history)
      ? body.history
          .slice(-10)
          .filter((h) => h && typeof h.content === 'string' && h.content.trim())
          .map((h) => ({
            role: (h.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
            content: String(h.content).trim().slice(0, 1200),
          }))
      : undefined;

    // Rate limit in its own short transaction: holding the counter row lock for the whole AI call
    // would serialise every request of the same user behind the slowest Gemini response.
    await unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const limited = await identity.rate(tx, 'ai-agent:' + actor.identity.id, 30, 60);
      if (limited) throw limited;
    });
    return runMeteredAiTurn(http, 'agent', () => unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const wsId = requestedWs || (await ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      if (!(await hasConsentPurpose(tx, w.id, 'transaction_analysis'))) fail('ACTION_NOT_ALLOWED', 403);
      const nowIso = new Date(actor.now).toISOString();
      const effectiveQuestion = !body?.editStep && history?.length ? resolveFollowUpUtterance(question, history) : question;
      const requestedConvId = typeof body?.conversationId === 'string' ? body.conversationId.trim().slice(0, 80) : undefined;
      const resolveResponse = async () => {
        const safety = tryHandleWebSafetyFastpath({ workspaceId: w.id, question, clockIso: nowIso, sensitiveNames: [actor.identity.name, actor.identity.email] });
        if (safety) return safety;
        const factRow = await loadWorkspaceFacts(tx, w);
        const isReadOnly = await isReadOnlyAiPermission(tx, w.id);
        const routed = await tryHandleTwoStepIntentRouting({
          tx,
          workspaceId: w.id,
          workspaceVersion: w.version,
          clockIso: nowIso,
          question,
          effectiveQuestion,
          factsPayload: factRow.payload,
          sensitiveNames: [actor.identity.name, actor.identity.email],
          isReadOnly,
          history,
          hasEditStep: Boolean(body?.editStep),
        });
        if (routed) return routed;
        const natural = await tryHandleNaturalRecording({ tx, workspaceId: w.id, workspaceVersion: w.version, clockIso: nowIso, question, factsPayload: factRow.payload, isReadOnly });
        if (natural) return natural;
        const qa = await tryHandleLedgerQa({ tx, workspaceId: w.id, clockIso: nowIso, question: effectiveQuestion, factsPayload: factRow.payload, hasEditStep: Boolean(body?.editStep) });
        if (qa) return qa;
        const shop = await tryHandleShoppingAdvisor({ tx, workspaceId: w.id, clockIso: nowIso, question: effectiveQuestion, factsPayload: factRow.payload, hasEditStep: Boolean(body?.editStep) });
        if (shop) return shop;
        const analytics = await tryHandleChatAnalytics({ tx, workspaceId: w.id, clockIso: nowIso, question: effectiveQuestion, factsPayload: factRow.payload, hasEditStep: Boolean(body?.editStep) });
        if (analytics) return analytics;
        const proactive = tryHandleProactiveRadarFastpath({ workspaceId: w.id, question: effectiveQuestion, factsPayload: factRow.payload, clockIso: nowIso });
        if (proactive) return proactive;
        const multiPlan = tryHandleMultiStepPlanFastpath({ workspaceId: w.id, question: effectiveQuestion, factsPayload: factRow.payload });
        if (multiPlan) return multiPlan;
        const advisor = await tryHandleFinancialAdvisorFastpath({ tx, workspaceId: w.id, question: effectiveQuestion, factsPayload: factRow.payload, clockIso: nowIso });
        if (advisor) return advisor;
        return runAiAgentOrchestrator({
          tx, workspaceId: w.id, actorId: actor.identity.id, clockIso: nowIso, question,
          factsPayload: factRow.payload, sensitiveNames: [actor.identity.name, actor.identity.email],
          retailSearchFetcher: fetch, conversationId: requestedConvId, history, selectedContext: body?.selectedContext,
          editStep:
            body?.editStep && Number.isFinite(Number(body.editStep.stepNo)) && typeof body.editStep.instruction === 'string'
              ? {
                  stepNo: Math.max(1, Math.min(10, Math.round(Number(body.editStep.stepNo)))),
                  instruction: body.editStep.instruction.trim().slice(0, 600),
                  ...(typeof body.editStep.baseTurnId === 'string' ? { baseTurnId: body.editStep.baseTurnId.slice(0, 80) } : {}),
                  ...(typeof body.editStep.baseQuestion === 'string' ? { baseQuestion: body.editStep.baseQuestion.slice(0, 600) } : {}),
                  ...(Array.isArray(body.editStep.priorSteps) ? { priorSteps: body.editStep.priorSteps.slice(0, 10) } : {}),
                }
              : undefined,
        });
      };
      const result = await resolveResponse();
      const conversationId = await persistAgentTurn(tx, { workspaceId: w.id, conversationId: requestedConvId, question, response: result, nowIso });
      return { ...result, conversationId };
    }));
  });
  registerAiConversationRoutes(app, { config, pool, identity, endpointEnvelope, ownedWorkspaceIds });
  app.post('/v2/ai/tool-execute', async (http, res) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = (http.body ?? {}) as { workspaceId?: string; toolName?: string; args?: Record<string, unknown>; idempotencyKey?: string; stepUpConfirmed?: boolean };
    const requestedWs = typeof body?.workspaceId === 'string' ? body.workspaceId.trim() : '';
    const toolName = String(body?.toolName ?? '') as AiToolName;
    const allowedTools: AiToolName[] = [
      'add_transaction', 'update_transaction', 'delete_transaction', 'create_budget', 'delete_budget',
      'update_plan_or_goal', 'create_plan_and_aim', 'manage_debts_shared_funds', 'manage_automation_rules', 'configure_agent_wallet',
    ];
    if (!allowedTools.includes(toolName)) fail('VALIDATION', 400);

    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const limited = await identity.rate(tx, 'ai-tool:' + actor.identity.id, 20, 60);
      if (limited) throw limited;
      const wsId = requestedWs || (await ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      const reqArgs = (body?.args ?? {}) as Record<string, unknown>;
      return executeGatedToolRequest({
        res, workspaceId: w.id, workspaceVersion: w.version, toolName, args: reqArgs, tx, subjectId: actor.identity.id,
        idempotencyKey: body?.idempotencyKey, stepUpConfirmed: body?.stepUpConfirmed,
        nowIso: new Date(actor.now).toISOString(),
        runTool: async () => {
          if (toolName === 'add_transaction' && reqArgs.expectedWorkspaceVersion !== undefined) {
            const freshness = checkProposalFreshness((await loadWorkspaceFacts(tx, w)).payload, w.version, reqArgs);
            if (freshness.stale) return res.code(409).send({ executed: false, code: 'STALE_PROPOSAL', message: freshness.message, diff: freshness }) as any;
          }
          return executeConfirmedToolCall({ tx, config, actor, workspace: w, runtimeStateDir, toolName, args: reqArgs });
        },
      });
    });
  });
  app.post('/v2/ai/hygiene-scan', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = (http.body ?? {}) as { workspaceId?: string };
    const requestedWs = typeof body?.workspaceId === 'string' ? body.workspaceId.trim() : '';
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const limited = await identity.rate(tx, 'ai-hygiene:' + actor.identity.id, 30, 60);
      if (limited) throw limited;
      const wsId = requestedWs || (await ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      const factRow = await loadWorkspaceFacts(tx, w);
      return scanWorkspaceHygiene(tx, w.id, factRow.payload, new Date(actor.now).toISOString());
    });
  });
  app.post('/v2/ai/hygiene-apply', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = (http.body ?? {}) as { workspaceId?: string; actions?: HygieneApplyAction[] };
    const requestedWs = typeof body?.workspaceId === 'string' ? body.workspaceId.trim() : '';
    const actions = Array.isArray(body?.actions) ? body.actions : [];
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const limited = await identity.rate(tx, 'ai-hygiene:' + actor.identity.id, 20, 60);
      if (limited) throw limited;
      const wsId = requestedWs || (await ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      return applyWorkspaceHygiene(tx, actor, w, actions, new Date(actor.now).toISOString());
    });
  });
  app.post('/v2/ai/hygiene-undo', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = (http.body ?? {}) as { workspaceId?: string; auditId?: string };
    const requestedWs = typeof body?.workspaceId === 'string' ? body.workspaceId.trim() : '';
    const auditId = typeof body?.auditId === 'string' ? body.auditId.trim() : '';
    if (!auditId) fail('VALIDATION', 400);
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const limited = await identity.rate(tx, 'ai-hygiene:' + actor.identity.id, 20, 60);
      if (limited) throw limited;
      const wsId = requestedWs || (await ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      return undoHygieneAudit(tx, actor, w, auditId);
    });
  });
  app.post('/v2/ai/merchant-learn', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = (http.body ?? {}) as {
      workspaceId?: string;
      rawPattern?: string;
      canonicalName?: string;
      defaultCategory?: string;
      needTier?: NeedTier;
    };
    const requestedWs = typeof body?.workspaceId === 'string' ? body.workspaceId.trim() : '';
    const rawPattern = typeof body?.rawPattern === 'string' ? body.rawPattern.trim() : '';
    const canonicalName = typeof body?.canonicalName === 'string' ? body.canonicalName.trim() : '';
    if (!rawPattern || !canonicalName) fail('VALIDATION', 400);
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const limited = await identity.rate(tx, 'ai-hygiene:' + actor.identity.id, 30, 60);
      if (limited) throw limited;
      const wsId = requestedWs || (await ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      return upsertLearnedMerchantAlias(tx, w.id, {
        rawPattern,
        canonicalName,
        defaultCategory: typeof body?.defaultCategory === 'string' ? body.defaultCategory.trim() : undefined,
        needTier: body?.needTier,
        nowIso: new Date(actor.now).toISOString(),
      });
    });
  });
  app.get('/v2/ai/briefing', async (http) => {
    if (config.profile !== 'user' || (http.headers.origin !== undefined && http.headers.origin !== config.origin)) {
      fail('FORBIDDEN', 403);
    }
    const query = (http.query ?? {}) as { workspaceId?: string };
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(false), http);
      const limited = await identity.rate(tx, 'ai-briefing:' + actor.identity.id, 30, 60);
      if (limited) throw limited;
      let wsId = typeof query?.workspaceId === 'string' ? query.workspaceId.trim() : '';
      if (!wsId) {
        wsId = (await ownedWorkspaceIds(tx, actor.identity.id))[0] ?? '';
      }
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      const factRow = await loadWorkspaceFacts(tx, w);
      const profileOpts = await safeSubquery(
        tx,
        'briefing_profile',
        async () => {
          const pr = await tx.one(
            `SELECT payday_of_month, default_statement_day, emergency_months_target
             FROM fw_commerce.user_finance_profile WHERE workspace_id = $1`,
            [w.id],
          );
          if (!pr) return undefined;
          return {
            paydayOfMonth: pr.payday_of_month ? Number(pr.payday_of_month) : null,
            defaultStatementDay: pr.default_statement_day ? Number(pr.default_statement_day) : null,
            emergencyMonthsTarget: pr.emergency_months_target ? Number(pr.emergency_months_target) : 3,
          };
        },
        undefined,
      );
      return computeProactiveBriefing(factRow.payload, new Date(actor.now).toISOString(), profileOpts);
    });
  });
  registerAiProactiveRoutes(app, { config, pool, identity, authorizeWorkspace, loadWorkspaceFacts, ownedWorkspaceIds });
  registerAiAgentGatewayRoutes(app, { config, pool, identity, authorizeWorkspace, ownedWorkspaceIds });
  registerAiMultiStepPlanRoutes(app, { config, pool, runtimeStateDir, identity, authorizeWorkspace, loadWorkspaceFacts, ownedWorkspaceIds });
  registerAiFinancialAdvisorRoutes(app, { pool, config });
  app.post('/v2/ai/transcribe', { bodyLimit: 6 * 1024 * 1024 }, async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    await unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const limited = await identity.rate(tx, 'ai-voice:' + actor.identity.id, 15, 60);
      if (limited) throw limited;
      return actor.identity.id;
    });
    const body = (http.body ?? {}) as { audioBase64?: string; mimeType?: string };
    const audioBase64 = typeof body?.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const mimeType = typeof body?.mimeType === 'string' ? body.mimeType.trim() : 'audio/webm';
    if (!audioBase64) fail('VALIDATION', 400);
    return runMeteredAiTurn(http, 'transcribe', async () => {
      try {
        return await transcribeAudioWithGemini({ audioBase64, mimeType });
      } catch {
        fail('VALIDATION', 400);
      }
    });
  });
  app.get('/v2/commerce/wishlist', async (http) => {
    if (config.profile !== 'user' || (http.headers.origin !== undefined && http.headers.origin !== config.origin)) {
      fail('FORBIDDEN', 403);
    }
    const query = (http.query ?? {}) as { workspaceId?: string };
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(false), http);
      let wsId = typeof query?.workspaceId === 'string' ? query.workspaceId.trim() : '';
      if (!wsId) wsId = (await ownedWorkspaceIds(tx, actor.identity.id))[0] ?? '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      const rows = (
        await tx.query(
          `SELECT id, title, tier, category, current_price_vnd, target_price_vnd, source_url, merchant_name, purchase_context, auto_alert_enabled, status, created_at, updated_at
           FROM fw_commerce.shopping_watchlist
           WHERE workspace_id = $1 AND status <> 'dismissed'
           ORDER BY updated_at DESC LIMIT 50`,
          [w.id],
        )
      ).rows;
      return {
        items: rows.map((r: any) => ({
          id: r.id,
          title: r.title,
          tier: r.tier,
          category: r.category,
          currentPriceVnd: Number(r.current_price_vnd),
          targetPriceVnd: r.target_price_vnd !== null ? Number(r.target_price_vnd) : null,
          sourceUrl: r.source_url,
          merchantName: r.merchant_name,
          purchaseContext: r.purchase_context,
          autoAlertEnabled: Boolean(r.auto_alert_enabled),
          status: r.status,
        })),
      };
    });
  });
  app.post('/v2/commerce/wishlist', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = (http.body ?? {}) as {
      workspaceId?: string;
      title?: string;
      tier?: string;
      category?: string;
      currentPriceVnd?: number;
      targetPriceVnd?: number | null;
      sourceUrl?: string;
      merchantName?: string;
      autoAlertEnabled?: boolean;
    };
    const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 160) : '';
    const currentPriceVnd = Math.round(Number(body?.currentPriceVnd ?? 0));
    if (!title || !Number.isFinite(currentPriceVnd) || currentPriceVnd <= 0) fail('VALIDATION', 400);
    const tier = ['tier1_retail', 'tier2_lifestyle_travel', 'tier3_major_asset'].includes(String(body?.tier))
      ? String(body?.tier)
      : 'tier1_retail';
    const targetPriceVnd =
      body?.targetPriceVnd && Number.isFinite(Number(body.targetPriceVnd)) && Number(body.targetPriceVnd) > 0
        ? Math.round(Number(body.targetPriceVnd))
        : Math.round(currentPriceVnd * 0.9);
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const limited = await identity.rate(tx, 'commerce-wishlist:' + actor.identity.id, 30, 60);
      if (limited) throw limited;
      const requestedWs = typeof body?.workspaceId === 'string' ? body.workspaceId.trim() : '';
      const wsId = requestedWs || (await ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      const id = randomUUID();
      await tx.query(
        `INSERT INTO fw_commerce.shopping_watchlist(
           workspace_id, id, title, tier, category, current_price_vnd, target_price_vnd, source_url, merchant_name, auto_alert_enabled
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          w.id,
          id,
          title,
          tier,
          String(body?.category || 'Mua sắm').slice(0, 80),
          currentPriceVnd,
          targetPriceVnd,
          String(body?.sourceUrl || '').slice(0, 400),
          String(body?.merchantName || '').slice(0, 120),
          body?.autoAlertEnabled !== false,
        ],
      );
      await tx.query(
        `INSERT INTO fw_commerce.wishlist_price_history(workspace_id, id, watchlist_id, observed_price_vnd, source)
         VALUES ($1, $2, $3, $4, 'assistant_copilot')`,
        [w.id, randomUUID(), id, currentPriceVnd],
      );
      return { saved: true, id, title, currentPriceVnd, targetPriceVnd, autoAlertEnabled: body?.autoAlertEnabled !== false };
    });
  });
  app.delete('/v2/commerce/wishlist/:id', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const id = String((http.params as any)?.id ?? '').trim();
    const query = (http.query ?? {}) as { workspaceId?: string };
    if (!id) fail('VALIDATION', 400);
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const wsId = typeof query?.workspaceId === 'string' && query.workspaceId.trim()
        ? query.workspaceId.trim()
        : (await ownedWorkspaceIds(tx, actor.identity.id))[0] ?? '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      const res = await tx.query(
        `UPDATE fw_commerce.shopping_watchlist SET status = 'dismissed', updated_at = clock_timestamp()
         WHERE workspace_id = $1 AND id = $2`,
        [w.id, id],
      );
      return { deleted: (res.rowCount ?? 0) > 0, id };
    });
  });
  app.get('/v2/commerce/agent-wallet', async (http) => {
    if (config.profile !== 'user' || (http.headers.origin !== undefined && http.headers.origin !== config.origin)) {
      fail('FORBIDDEN', 403);
    }
    const query = (http.query ?? {}) as { workspaceId?: string };
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(false), http);
      const wsId = typeof query?.workspaceId === 'string' && query.workspaceId.trim()
        ? query.workspaceId.trim()
        : (await ownedWorkspaceIds(tx, actor.identity.id))[0] ?? '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      const curMonth = vnMonth(actor.now);
      return getAgentWallet(tx, w.id, curMonth);
    });
  });
  app.post('/v2/commerce/agent-wallet', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    if (!AGENT_PAYMENTS_ENABLED) fail('NOT_FOUND', 404); // CON-L17: ngoài phạm vi bản dự thi
    const body = (http.body ?? {}) as {
      workspaceId?: string;
      enabled?: boolean;
      paused?: boolean;
      monthlyCapVnd?: number;
      perTxLimitVnd?: number;
      merchantWhitelist?: string[];
    };
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const limited = await identity.rate(tx, 'agent-wallet:' + actor.identity.id, 30, 60);
      if (limited) throw limited;
      const wsId = typeof body?.workspaceId === 'string' && body.workspaceId.trim()
        ? body.workspaceId.trim()
        : (await ownedWorkspaceIds(tx, actor.identity.id))[0] ?? '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      const curMonth = vnMonth(actor.now);
      const current = await getAgentWallet(tx, w.id, curMonth);
      return saveAgentWallet(tx, {
        ...current,
        ...(typeof body.enabled === 'boolean' ? { enabled: body.enabled } : {}),
        ...(typeof body.paused === 'boolean' ? { paused: body.paused } : {}),
        ...(typeof body.monthlyCapVnd === 'number' ? { monthlyCapVnd: body.monthlyCapVnd } : {}),
        ...(typeof body.perTxLimitVnd === 'number' ? { perTxLimitVnd: body.perTxLimitVnd } : {}),
        ...(Array.isArray(body.merchantWhitelist) ? { merchantWhitelist: body.merchantWhitelist.map(String) } : {}),
      });
    });
  });
  app.post('/v2/commerce/payment-intents', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    if (!AGENT_PAYMENTS_ENABLED) fail('NOT_FOUND', 404); // CON-L17
    const body = (http.body ?? {}) as {
      workspaceId?: string;
      merchantCanonical?: string;
      amountVnd?: number;
      category?: string;
      expectedBaselineVnd?: number;
    };
    const merchantCanonical = typeof body?.merchantCanonical === 'string' ? body.merchantCanonical.trim() : '';
    const amountVnd = Math.round(Number(body?.amountVnd ?? 0));
    if (!merchantCanonical || !Number.isFinite(amountVnd) || amountVnd <= 0) fail('VALIDATION', 400);
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const wsId = typeof body?.workspaceId === 'string' && body.workspaceId.trim()
        ? body.workspaceId.trim()
        : (await ownedWorkspaceIds(tx, actor.identity.id))[0] ?? '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      if (await isReadOnlyAiPermission(tx, w.id)) {
        return {
          allowed: false,
          blockCode: 'AI_READ_ONLY',
          blockReason: 'Quyền AI đang ở mức Chỉ đọc (Read-Only). Hãy cấp quyền lại tại /privacy-center.',
          policyLayers: [{ layer: '0. AI Permission Tier', passed: false, detail: 'Đang ở chế độ Read-Only' }],
        };
      }
      return prepareBillOrCheckout({
        tx,
        workspaceId: w.id,
        merchantCanonical,
        amountVnd,
        category: typeof body?.category === 'string' ? body.category : 'Hóa đơn',
        expectedBaselineVnd: typeof body?.expectedBaselineVnd === 'number' ? body.expectedBaselineVnd : undefined,
        nowMs: actor.now,
      });
    });
  });
  app.post('/v2/commerce/payment-intents/settle', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    if (!AGENT_PAYMENTS_ENABLED) fail('NOT_FOUND', 404); // CON-L17
    const body = (http.body ?? {}) as {
      workspaceId?: string;
      intentToken?: string;
      passkeyVerified?: boolean;
      passkeyProofToken?: string;
    };
    const intentToken = typeof body?.intentToken === 'string' ? body.intentToken.trim() : '';
    if (!intentToken) fail('VALIDATION', 400);
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const wsId = typeof body?.workspaceId === 'string' && body.workspaceId.trim()
        ? body.workspaceId.trim()
        : (await ownedWorkspaceIds(tx, actor.identity.id))[0] ?? '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      if (await isReadOnlyAiPermission(tx, w.id)) {
        fail('ACTION_NOT_ALLOWED', 403);
      }
      let proofValid = false;
      if (typeof body?.passkeyProofToken === 'string' && body.passkeyProofToken.trim()) {
        let claims: { kind: string; sub: string; exp: number; nonce?: string; intent?: string } | null = null;
        try {
          claims = open<{ kind: string; sub: string; exp: number; nonce?: string; intent?: string }>(
            config.replayKey,
            body.passkeyProofToken.trim(),
            'ap2-step-up',
          );
        } catch {
          claims = null;
        }
        proofValid =
          !!claims &&
          claims.kind === 'ap2_step_up' &&
          claims.sub === actor.identity.id &&
          claims.exp >= actor.now &&
          typeof claims.nonce === 'string' &&
          (!claims.intent || claims.intent === intentToken);
        if (proofValid) {
          // A step-up proof authorises exactly one settlement.
          const used = await tx.query(
            "INSERT INTO fw_auth.nonces(principal,nonce,expires_at) VALUES($1,$2,clock_timestamp()+interval '10 minutes') ON CONFLICT DO NOTHING",
            ['ap2:' + actor.identity.id, claims!.nonce],
          );
          if ((used.rowCount ?? 0) === 0) proofValid = false;
        }
      }
      const passkeyVerified = config.mode === 'production' ? proofValid : proofValid || Boolean(body?.passkeyVerified);
      return settlePaymentIntent({
        tx,
        workspaceId: w.id,
        intentToken,
        passkeyVerified,
        nowMs: actor.now,
      });
    });
  });
  app.post('/v2/commerce/bank-webhook', async (http) => {
    if (!AGENT_PAYMENTS_ENABLED) fail('NOT_FOUND', 404); // CON-L17
    const secret = process.env.FW_BANK_WEBHOOK_SECRET?.trim() || process.env.BANK_WEBHOOK_SECRET?.trim() || '';
    const rawBody = typeof (http as any).rawBody === 'string' ? (http as any).rawBody : JSON.stringify(http.body ?? {});
    if (!verifyBankWebhookAuth(http.headers as Record<string, string | string[] | undefined>, rawBody, secret)) {
      fail('UNAUTHORIZED', 401);
    }
    const payload = (http.body ?? {}) as BankWebhookPayload;
    return unitOfWork(pool, async (tx) => {
      return processBankWebhook({ tx, payload });
    });
  });
  app.get('/v2/privacy/overview', async (http) => {
    if (config.profile !== 'user' || (http.headers.origin !== undefined && http.headers.origin !== config.origin)) {
      fail('FORBIDDEN', 403);
    }
    const query = (http.query ?? {}) as { workspaceId?: string };
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(false), http);
      const wsId =
        typeof query?.workspaceId === 'string' && query.workspaceId.trim()
          ? query.workspaceId.trim()
          : (await ownedWorkspaceIds(tx, actor.identity.id))[0] ?? '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      const factRow = await loadWorkspaceFacts(tx, w);
      return getGovernanceOverview(tx, w.id, factRow.payload, vnMonth(actor.now));
    });
  });
  app.post('/v2/privacy/consents', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = (http.body ?? {}) as { workspaceId?: string; purposes?: ConsentPurpose[] };
    const purposes = Array.isArray(body?.purposes) ? body.purposes : [];
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const limited = await identity.rate(tx, 'privacy:' + actor.identity.id, 30, 60);
      if (limited) throw limited;
      const wsId =
        typeof body?.workspaceId === 'string' && body.workspaceId.trim()
          ? body.workspaceId.trim()
          : (await ownedWorkspaceIds(tx, actor.identity.id))[0] ?? '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      return updateDataConsents(tx, w.id, actor.identity.id, purposes);
    });
  });
  app.post('/v2/privacy/ai-permission', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = (http.body ?? {}) as {
      workspaceId?: string;
      tier?: AiPermissionTier;
      expiresInDays?: number;
      revoke?: boolean;
    };
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const limited = await identity.rate(tx, 'privacy:' + actor.identity.id, 30, 60);
      if (limited) throw limited;
      if (body?.tier === 'auto_envelope' && !body?.revoke) { identity.fresh(actor); await identity.assertNoRecentReset(tx, actor.identity.id); } // FR-AUTH-09, 10
      const wsId =
        typeof body?.workspaceId === 'string' && body.workspaceId.trim()
          ? body.workspaceId.trim()
          : (await ownedWorkspaceIds(tx, actor.identity.id))[0] ?? '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      return updateAiPermissionTier(tx, w.id, actor.identity.id, {
        tier: body?.tier,
        expiresInDays: body?.expiresInDays,
        revoke: body?.revoke,
        curMonth: vnMonth(actor.now),
      });
    });
  });
  app.get('/v2/privacy/export', async (http) => {
    if (config.profile !== 'user' || (http.headers.origin !== undefined && http.headers.origin !== config.origin)) {
      fail('FORBIDDEN', 403);
    }
    const query = (http.query ?? {}) as { workspaceId?: string };
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(false), http);
      identity.fresh(actor); await identity.assertNoRecentReset(tx, actor.identity.id); // G13: FR-AUTH-09, FR-AUTH-10
      const wsId =
        typeof query?.workspaceId === 'string' && query.workspaceId.trim()
          ? query.workspaceId.trim()
          : (await ownedWorkspaceIds(tx, actor.identity.id))[0] ?? '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      const factRow = await loadWorkspaceFacts(tx, w);
      return exportWorkspaceDataBundle(tx, w.id, factRow.payload);
    });
  });
  app.post('/v2/privacy/forget', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = (http.body ?? {}) as { workspaceId?: string };
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const limited = await identity.rate(tx, 'privacy-forget:' + actor.identity.id, 10, 60);
      if (limited) throw limited;
      const wsId =
        typeof body?.workspaceId === 'string' && body.workspaceId.trim()
          ? body.workspaceId.trim()
          : (await ownedWorkspaceIds(tx, actor.identity.id))[0] ?? '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      return executeRightToBeForgotten(
        tx,
        w.id,
        actor.identity.id,
        vnMonth(actor.now),
      );
    });
  });
  app.post('/v2/ai/rag/sync', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = (http.body ?? {}) as { workspaceId?: string };
    const requestedWs = typeof body?.workspaceId === 'string' ? body.workspaceId.trim() : '';
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const limited = await identity.rate(tx, 'ai-rag-sync:' + actor.identity.id, 20, 60);
      if (limited) throw limited;
      const wsId = requestedWs || (await ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      if (!(await hasConsentPurpose(tx, w.id, 'semantic_memory_rag'))) {
        return {
          synced: false,
          consentRequired: true,
          memoryChunks: 0,
          knowledgeChunks: 0,
          redactedPiiCount: 0,
        };
      }
      const factRow = await loadWorkspaceFacts(tx, w);
      const mem = await indexWorkspaceMemory({
        tx,
        workspaceId: w.id,
        factsPayload: factRow.payload,
        sensitiveNames: actor.identity.name ? [actor.identity.name] : [],
      });
      const kbCount = await syncKnowledgeBaseToDb(tx);
      return {
        synced: true,
        memoryChunks: mem.indexedCount,
        knowledgeChunks: kbCount,
        redactedPiiCount: mem.totalPiiRedacted,
      };
    });
  });
  app.post('/v2/ai/rag/search', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = (http.body ?? {}) as { workspaceId?: string; query?: string; topK?: number };
    const requestedWs = typeof body?.workspaceId === 'string' ? body.workspaceId.trim() : '';
    const query = typeof body?.query === 'string' ? body.query.trim().slice(0, 400) : '';
    if (!query) fail('VALIDATION', 400);
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const limited = await identity.rate(tx, 'ai-rag-search:' + actor.identity.id, 30, 60);
      if (limited) throw limited;
      const wsId = requestedWs || (await ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      const factRow = await loadWorkspaceFacts(tx, w);
      const memorySearch = await hybridRetrieveMemory({
        tx,
        workspaceId: w.id,
        factsPayload: factRow.payload,
        query,
        sensitiveNames: actor.identity.name ? [actor.identity.name] : [],
        topK: typeof body?.topK === 'number' ? Math.max(1, Math.min(20, body.topK)) : 10,
      });
      const knowledgeHits = await searchKnowledgeBase(query, { tx, topK: 3 });
      return { query, memorySearch, knowledgeHits };
    });
  });
  app.get('/v2/plan-aim/workbook', async (http) => {
    if (config.profile !== 'user' || (http.headers.origin !== undefined && http.headers.origin !== config.origin)) {
      fail('FORBIDDEN', 403);
    }
    const query = (http.query ?? {}) as { workspaceId?: string };
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(false), http);
      let wsId = typeof query?.workspaceId === 'string' ? query.workspaceId.trim() : '';
      if (!wsId) {
        const owned = await ownedWorkspaceIds(tx, actor.identity.id);
        wsId = owned[0] ?? '';
      }
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      const loaded = await loadPlanAimWorkbookRecord(tx, config, runtimeStateDir, actor.identity.id, w.id);
      const factRow = await loadWorkspaceFacts(tx, w);
      const workbook = loaded ?? buildWorkbookFromLedger(factRow.payload, new Date(actor.now).toISOString(), null);
      return { workbook, evaluated: evaluateWorkbookFormulas(workbook), persisted: Boolean(loaded) };
    });
  });
  app.put('/v2/plan-aim/workbook', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = (http.body ?? {}) as { workspaceId?: string; workbook?: PlanAimWorkbook };
    const requestedWs = typeof body?.workspaceId === 'string' ? body.workspaceId.trim() : '';
    const wb = body?.workbook;
    if (!wb || !wb.goalsSheet || !wb.fiveYearSheet || !wb.whatIfSheet) fail('VALIDATION', 400);
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const wsId = requestedWs || (await ownedWorkspaceIds(tx, actor.identity.id))[0] || '';
      if (!wsId) fail('NOT_FOUND', 404);
      const w = await authorizeWorkspace(tx, actor, { ...endpointEnvelope(false), workspaceId: wsId });
      await tx.context(actor.identity.id, w.id);
      const saved = await savePlanAimWorkbookRecord(tx, config, runtimeStateDir, actor.identity.id, w.id, wb, { checkVersion: true });
      return { saved: true, workbook: saved, evaluated: evaluateWorkbookFormulas(saved) };
    });
  });
  app.post('/v2/webauthn/register/options', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    return unitOfWork(pool, async tx => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const limited = await identity.rate(tx, 'webauthn-reg:' + actor.identity.id, 10, 900);
      if (limited) throw limited;
      const existing = await loadPasskeys(tx, runtimeStateDir, config.replayKey, config.profile, actor.identity.id, actor.identity.epoch);
      const issued = await issueWebAuthnChallengeDb(tx, config.pepper, 'register', actor.identity.id, actor.identity.epoch, false);
      return {
        challengeId: issued.challengeId,
        challenge: issued.challenge,
        rp: { name: 'FinWeave', id: new URL(config.origin).hostname },
        user: { id: actor.identity.id, email: actor.identity.email, name: actor.identity.name },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
        timeout: 60000,
        authenticatorSelection: { userVerification: 'required', residentKey: 'preferred' },
        excludeCredentials: existing.map(r => ({ type: 'public-key', id: r.credentialId })),
      };
    });
  });
  app.post('/v2/webauthn/register/verify', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = (http.body ?? {}) as Record<string, unknown>;
    return unitOfWork(pool, async tx => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const pending = await consumeWebAuthnChallengeDb(tx, body.challengeId, 'register');
      if (pending.synthetic || pending.subjectId !== actor.identity.id || pending.epoch !== actor.identity.epoch) {
        fail('CHALLENGE_INVALID', 401);
      }
      const record = verifyWebAuthnRegistration(body, pending.challenge, config.origin, actor.identity.epoch);
      const existing = await loadPasskeys(tx, runtimeStateDir, config.replayKey, config.profile, actor.identity.id, actor.identity.epoch);
      const updated = [...existing.filter(r => r.credentialId !== record.credentialId), record];
      await identity.assertNoRecentReset(tx, actor.identity.id); await savePasskeys(tx, runtimeStateDir, config.replayKey, config.pepper, config.profile, actor.identity.id, actor.identity.epoch, updated); // FR-AUTH-10
      return { registered: true, credentialId: record.credentialId, count: updated.length };
    });
  });
  app.post('/v2/webauthn/authenticate/options', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = (http.body ?? {}) as { email?: unknown };
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(email)) fail('BAD_REQUEST', 400);
    return unitOfWork(pool, async tx => {
      await identity.control(tx);
      const limited = await identity.rate(tx, 'webauthn-auth:' + email, 10, 900);
      if (limited) throw limited;
      const row = await tx.one('SELECT id, epoch, state FROM fw_auth.identities WHERE email=$1', [email]);
      const records = row && row.state === 'active'
        ? await loadPasskeys(tx, runtimeStateDir, config.replayKey, config.profile, row.id, row.epoch)
        : [];
      const synthetic = !row || row.state !== 'active' || records.length === 0;
      const issued = await issueWebAuthnChallengeDb(
        tx,
        config.pepper,
        'authenticate',
        synthetic ? null : row.id,
        synthetic ? 0 : row.epoch,
        synthetic,
      );
      return {
        challengeId: issued.challengeId,
        challenge: issued.challenge,
        rpId: new URL(config.origin).hostname,
        allowCredentials: synthetic
          ? [{ type: 'public-key', id: syntheticCredentialId(config.pepper, email) }]
          : records.map(r => ({ type: 'public-key', id: r.credentialId })),
        timeout: 60000,
        userVerification: 'required',
      };
    });
  });
  app.post('/v2/webauthn/authenticate/verify', async (http, res) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = (http.body ?? {}) as Record<string, unknown>;
    const delivery = await unitOfWork(pool, async tx => {
      const recovery = await identity.control(tx);
      const limited = await identity.rate(tx, 'ip:' + ipBucket(http), 30);
      if (limited) throw limited;
      const pending = await consumeWebAuthnChallengeDb(tx, body.challengeId, 'authenticate');
      if (pending.synthetic || !pending.subjectId) fail('CHALLENGE_INVALID', 401);
      const row = await tx.one('SELECT * FROM fw_auth.identities WHERE id=$1 FOR UPDATE', [pending.subjectId]);
      if (!row || row.state !== 'active' || row.epoch !== pending.epoch) fail('CHALLENGE_INVALID', 401);
      const records = await loadPasskeys(tx, runtimeStateDir, config.replayKey, config.profile, row.id, row.epoch);
      const idx = records.findIndex(r => r.credentialId === body.credentialId);
      if (idx < 0) fail('CHALLENGE_INVALID', 401);
      const target = records[idx]!;
      const newSignCount = verifyWebAuthnAssertion(body, pending.challenge, config.origin, target);
      const updated = records.map((r, i) => (i === idx ? { ...r, signCount: newSignCount } : r));
      await savePasskeys(tx, runtimeStateDir, config.replayKey, config.pepper, config.profile, row.id, row.epoch, updated);
      return await identity.issue(tx, row, recovery, null);
    });
    if (delivery.cookies) res.header('Set-Cookie', delivery.cookies);
    return delivery.data;
  });
  app.post('/v2/webauthn/step-up/options', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const limited = await identity.rate(tx, 'webauthn-stepup:' + actor.identity.id, 20, 900);
      if (limited) throw limited;
      const records = await loadPasskeys(tx, runtimeStateDir, config.replayKey, config.profile, actor.identity.id, actor.identity.epoch);
      if (records.length === 0) fail('NOT_FOUND', 404);
      const issued = await issueWebAuthnChallengeDb(
        tx,
        config.pepper,
        'authenticate',
        actor.identity.id,
        actor.identity.epoch,
        false,
      );
      return {
        challengeId: issued.challengeId,
        challenge: issued.challenge,
        rpId: new URL(config.origin).hostname,
        allowCredentials: records.map((r) => ({ type: 'public-key' as const, id: r.credentialId })),
        timeout: 60000,
        userVerification: 'required' as const,
      };
    });
  });
  app.post('/v2/webauthn/step-up/verify', async (http) => {
    if (config.profile !== 'user' || http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    const body = (http.body ?? {}) as Record<string, unknown>;
    return unitOfWork(pool, async (tx) => {
      const actor = await identity.actor(tx, endpointEnvelope(true), http);
      const pending = await consumeWebAuthnChallengeDb(tx, body.challengeId, 'authenticate');
      if (pending.synthetic || pending.subjectId !== actor.identity.id || pending.epoch !== actor.identity.epoch) {
        fail('CHALLENGE_INVALID', 401);
      }
      const records = await loadPasskeys(tx, runtimeStateDir, config.replayKey, config.profile, actor.identity.id, actor.identity.epoch);
      const idx = records.findIndex((r) => r.credentialId === body.credentialId);
      if (idx < 0) fail('CHALLENGE_INVALID', 401);
      const target = records[idx]!;
      const newSignCount = verifyWebAuthnAssertion(body, pending.challenge, config.origin, target);
      const updated = records.map((r, i) => (i === idx ? { ...r, signCount: newSignCount } : r));
      await savePasskeys(tx, runtimeStateDir, config.replayKey, config.pepper, config.profile, actor.identity.id, actor.identity.epoch, updated);
      const boundIntent = typeof body.intentToken === 'string' && /^fw_pi_[0-9a-f]{32}$/.test(body.intentToken) ? body.intentToken : undefined;
      const passkeyProofToken = seal(
        config.replayKey,
        { kind: 'ap2_step_up', sub: actor.identity.id, exp: actor.now + 300_000, nonce: token(), ...(boundIntent ? { intent: boundIntent } : {}) },
        'ap2-step-up',
      );
      return { verified: true, passkeyProofToken };
    });
  });
  app.post('/v2/demo/sandbox', async (http, res) => {
    if (config.profile !== 'user') fail('FORBIDDEN', 403);
    if (http.headers.origin !== undefined && http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    if (!isSandboxEnabled(config)) fail('FORBIDDEN', 403);
    await requireTurnstile(http.headers); // FR-AUTH-14, FR-DEMO-01: /sandbox chạy Turnstile
    const body = (http.body && typeof http.body === 'object' ? http.body : {}) as { scenario?: unknown; consents?: unknown };
    const scenario = normalizeSandboxScenario(body.scenario);
    const consents = normalizeSandboxConsents(body.consents);
    const ipLimit = ports.sandboxLimits?.ipLimit ?? SANDBOX_IP_RATE_LIMIT;
    const ipWindowS = ports.sandboxLimits?.ipWindowS ?? SANDBOX_IP_RATE_WINDOW_S;
    const globalLimit = ports.sandboxLimits?.globalLimit ?? SANDBOX_GLOBAL_RATE_LIMIT;
    const globalWindowS = ports.sandboxLimits?.globalWindowS ?? SANDBOX_GLOBAL_RATE_WINDOW_S;
    const result = await unitOfWork(pool, async (tx) => {
      const recovery = await identity.control(tx);
      const limited = await identity.rate(tx, 'demo-sandbox:' + ipBucket(http), ipLimit, ipWindowS);
      if (limited) throw limited;
      const now = await tx.now();
      const globalLimited = await identity.rate(tx, 'demo-sandbox:global', globalLimit, globalWindowS);
      if (globalLimited) throw globalLimited;
      const suffix = randomUUID().replace(/-/g, '').slice(0, 16);
      const subjectId = 'sbx-' + suffix;
      const demoEmail = `judge-${suffix}@sandbox.finweave.demo`;
      const ident = await tx.one(
        `INSERT INTO fw_auth.identities(id, email, name, password, state, epoch) VALUES ($1,$2,$3,$4,'active',0) RETURNING *`,
        [subjectId, demoEmail, 'Giám khảo MoMo', sandboxDummyPassword],
      );
      const wsId = 'ws-sbx-' + suffix;
      await seedSandboxWorkspace(tx, {
        subjectId,
        workspaceId: wsId,
        identity: ident,
        now,
        recovery,
        scenario,
      });
      await updateDataConsents(tx, wsId, subjectId, consents, { isNewWorkspace: true });
      const delivery = await identity.issue(tx, ident, recovery, null, {
        idleMs: SANDBOX_IDLE_TTL_MS,
        absoluteMs: SANDBOX_ABSOLUTE_TTL_MS,
        isSandbox: true,
      });
      return { delivery, workspaceId: wsId, seeded: true, scenario, consents };
    });
    if (result.delivery.cookies) res.header('Set-Cookie', result.delivery.cookies);
    return {
      ...result.delivery.data,
      workspaceId: result.workspaceId,
      seeded: result.seeded,
      isSandbox: true,
      scenario: result.scenario,
      consents: result.consents,
      aiPermissionTier: 'co_pilot',
    };
  });
  app.post('/v2/demo/sandbox/reset', async (http) => {
    if (config.profile !== 'user') fail('FORBIDDEN', 403);
    if (http.headers.origin !== undefined && http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
    if (!isSandboxEnabled(config)) fail('FORBIDDEN', 403);
    const body = (http.body && typeof http.body === 'object' ? http.body : {}) as { scenario?: unknown };
    const scenario = normalizeSandboxScenario(body.scenario);
    const result = await unitOfWork(pool, async (tx) => {
      const env = {
        contractVersion: '2.0.0',
        requestId: token(),
        workspaceId: null,
        operationId: 'demoSandboxReset',
        input: {},
        mutation: { idempotencyKey: token(), expectedWorkspaceVersion: null, expectedObjectVersions: {}, previewToken: null },
      } as any;
      const actor = await identity.actor(tx, env, http);
      if (!actor.session.is_sandbox) fail('FORBIDDEN', 403);
      await tx.query(`UPDATE fw_finance.workspaces SET blocked = true WHERE subject_id = $1 AND is_sandbox = true`, [actor.identity.id]);
      const wsId = 'ws-sbx-' + randomUUID().replace(/-/g, '').slice(0, 16);
      await seedSandboxWorkspace(tx, {
        subjectId: actor.identity.id,
        workspaceId: wsId,
        identity: actor.identity,
        now: actor.now,
        recovery: actor.recovery,
        scenario,
      });
      return { workspaceId: wsId, scenario, seeded: true, isSandbox: true };
    });
    return result;
  });
  registerAuthResendRoute(app, { pool, config, identity, mail });
  app.get('/v2/dev/latest-otp', async (_http, res) => {
    if (config.mode === 'production' || !config.local) return res.code(404).send({ available: false });
    try {
      const raw = await readFile(resolve(runtimeStateDir, 'mail', 'latest-otp.json'), 'utf8');
      const parsed = JSON.parse(raw);
      return { available: true, email: parsed.email, code: parsed.code, challengeId: parsed.challengeId, createdAt: parsed.createdAt };
    } catch {
      return res.code(200).send({ available: false });
    }
  });
  app.addHook('onSend', async (req, res, payload) => {
    res.header('Cache-Control', 'no-store').header('X-FW-Contract-Revision', revision).header('X-FW-Business-Revision', businessRevision).header('X-FW-Assistant-Revision', 'FW-ASSISTANT-002').header('X-FW-Ops-Revision', opsRevision);
    if (req.headers.origin === config.origin) { res.header('Access-Control-Allow-Origin', config.origin).header('Access-Control-Allow-Credentials', 'true').header('Vary', 'Origin'); }
    return payload;
  });
  app.setErrorHandler((error, request, res) => {
    if ((request.body as any)?.operationId === 'sendAssistantMessage') {
      const internal = error as any, code = String(internal.code ?? '');
      const frames = String(internal.stack ?? '').split('\n').slice(1, 4).map(line => line.match(/([a-zA-Z0-9_-]+\.ts:\d+:\d+)/)?.[1] ?? 'runtime');
      console.error(JSON.stringify({ safeCode: 'CHAT_REQUEST_FAILED', requestId: /^[A-Za-z0-9_-]{1,80}$/.test(String((request.body as any)?.requestId ?? '')) ? (request.body as any).requestId : 'invalid_request', stage: (request as any).fwChatStage ?? 'validation', kind: internal.name, code: /^[A-Z0-9_]{1,80}$/.test(code) ? code : null, responseContract: String(internal.message ?? '').startsWith('RESPONSE_CONTRACT:'), frames }));
    }
    const e = error instanceof ApiError ? error : error instanceof EngineInputError ? new ApiError('VALIDATION', 400) : new ApiError((error as any).code === 'FST_ERR_CTP_BODY_TOO_LARGE' ? 'PAYLOAD_TOO_LARGE' : (error as any).statusCode === 415 ? 'UNSUPPORTED_MEDIA_TYPE' : (error as any).statusCode === 400 ? 'BAD_REQUEST' : 'SERVICE_UNAVAILABLE', (error as any).statusCode === 413 ? 413 : (error as any).statusCode === 415 ? 415 : (error as any).statusCode === 400 ? 400 : 503);
    if ((request.body as any)?.operationId === 'opsGetCommandOutcome' && e.status === 503) e.outcome = 'unknown';
    const requestId = (request.body as any)?.requestId;
    const body = { contractVersion: '2.0.0', requestId: typeof requestId === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(requestId) ? requestId : 'invalid_request', workspaceVersion: null, code: e.code, message: e.message, retryable: e.status === 503 || e.status === 429, retryAfterSeconds: e.status === 429 ? (e.retryAfterSeconds ?? 60) : null, fieldErrors: [], outcome: e.outcome, ...(e.resultRef ? { resultRef: e.resultRef } : {}) };
    if (e.itemErrors) Object.assign(body, { itemErrors: e.itemErrors });
    if (!validator('Error')(body)) throw Error('INVALID_ERROR_ENVELOPE');
    if (['signOut', 'adminSignOut'].includes((request.body as any)?.operationId) && e.status === 401) {
      res.header('Set-Cookie', sessionCookies('', '', (request.body as any)?.operationId === 'adminSignOut', config.origin.startsWith('https://')));
    }
    if (e.status === 429) res.header('Retry-After', String(body.retryAfterSeconds ?? 60));
    res.code(e.status).send(body);
  });
  app.setNotFoundHandler(() => { fail('NOT_FOUND', 404); });
  // P0-11 (G-17): Android đã bỏ từ SRS v4. Ở production, đường đăng nhập native (Bearer + x-fw-native-proof)
  // và collector (x-fw-collector-proof) coi như không tồn tại: trả 404 trước mọi xử lý khác.
  const nativeDisabled = config.mode === 'production' && config.profile === 'user';
  const isNativeRequest = (op: string, http: FastifyRequest) => nativeOnlyOperations.includes(op)
    || http.headers['x-fw-native-proof'] !== undefined || http.headers['x-fw-collector-proof'] !== undefined
    || http.headers['x-fw-client'] === 'android' || /^Bearer\s/i.test(String(http.headers.authorization ?? ''));
  if (nativeDisabled) app.addHook('onRequest', async http => {
    if (http.headers['x-fw-native-proof'] !== undefined || http.headers['x-fw-collector-proof'] !== undefined) fail('NOT_FOUND', 404);
  });
  for (const op of config.profile === 'user' ? userOperations : opsOperations) {
    const path = Object.entries(contract.paths).find(([, value]: any) => value.post?.operationId === op)?.[0];
    if (!path) throw Error('MISSING_OPERATION:' + op);
    app.post(path, async (http, res) => {
      if (nativeDisabled && isNativeRequest(op, http)) fail('NOT_FOUND', 404);
      if (http.headers['x-fw-contract-revision'] !== revision) fail('CONTRACT_VERSION_UNSUPPORTED', 400);
      if (!String(http.headers['content-type']).startsWith('application/json')) fail('UNSUPPORTED_MEDIA_TYPE', 415);
      const req = parse(op, http.body);
      (http as any).fwLogMeta = {
        requestId: req.requestId,
        operationId: op,
        opClass: req.mutation ? ('write' as const) : ('read' as const),
        workspaceId: req.workspaceId,
      };
      const browser = !!http.headers.cookie || http.headers['x-fw-client'] === 'web' || config.profile === 'ops' || ['verifyIdentityChallenge', 'requestPasswordReset', 'resetIdentityPassword', 'redeemOwnerRecoveryCode'].includes(op);
      if (op === 'verifyNativeIdentityChallenge' && http.headers['x-fw-client'] !== 'android') fail('BAD_REQUEST');
      if (config.profile === 'user' && (op === 'registerIdentity' || op === 'requestPasswordReset')) await requireTurnstile(http.headers); // FR-AUTH-14, ngoài transaction
      if (['registerIdentity', 'signIn', 'verifyIdentityChallenge', 'verifyNativeIdentityChallenge'].includes(op) && http.headers.authorization) fail('UNAUTHENTICATED', 401);
      if (browser) {
        if (http.headers.origin !== config.origin) fail('FORBIDDEN', 403);
      } else if (http.headers.origin !== undefined) fail('FORBIDDEN', 403);
      const opsBusiness = config.profile === 'ops' && opsBusinessOperations.includes(op);
      let conversation: (PreparedConversation & { reply: Awaited<ReturnType<ConversationModel>> }) | undefined;
      if (config.profile === 'user' && op === 'sendAssistantMessage' && (config.mode === 'production' || ports.converse)) {
        (http as any).fwChatStage = 'admission';
        const captured = await unitOfWork(pool, async tx => { const actor = await identity.actor(tx, req, http); const prepared = await prepareConversation(tx, config, actor, req); if (!prepared) return null; const limited = await identity.rate(tx, 'chat:' + actor.identity.id, 20, 60); if (limited) throw limited; return prepared; });
        (http as any).fwChatStage = 'model';
        if (captured) conversation = { ...captured, reply: await (ports.converse ?? geminiConversation)(captured.packet) };
      }
      let recognized: OcrResult | undefined;
      if (config.profile === 'user' && op === 'scanScreenshot') {
        // Authorize and charge admission before external OCR, then reauthorize before persisting.
        const admission = await unitOfWork(pool, async tx => {
          const actor = await identity.actor(tx, req, http);
          const w = await authorizeWorkspace(tx, actor, req);
          const account = await object(tx, w.id, 'accounts', req.input.accountId);
          if (account.payload.archived) fail('ACTION_NOT_ALLOWED');
          const limited = await identity.rate(tx, 'screenshot:' + actor.identity.id, 30, 900);
          return limited ?? decodeScreenshot(req.input.imageBase64, req.input.mimeType);
        });
        if (admission instanceof ApiError) throw admission;
        recognized = await (ports.recognizeScreenshot ?? recognizeScreenshot)(admission);
      }
      if (op === 'sendAssistantMessage') (http as any).fwChatStage = 'persist';
      const result = await unitOfWork(opsBusiness ? businessPool! : pool, async tx => {
        // Share lock serializes maintenance with admission through COMMIT.
        // Denial/reset/revoke workflows remain available; backup/witness/erase are host ports.
        {
          const control = await tx.one('SELECT * FROM fw_control.read_state()');
          const denial = ['signOut', 'revokeSession', 'revokeDevice', 'adminSignOut', 'requestPasswordReset', 'resetIdentityPassword', 'redeemOwnerRecoveryCode'];
          if (control!.maintenance && req.mutation && !denial.includes(op)) fail('SERVICE_UNAVAILABLE', 503);
        }
        let delivery: Delivery | ApiError;
        if (config.profile === 'user' && ['registerIdentity', 'signIn', 'verifyIdentityChallenge', 'verifyNativeIdentityChallenge', 'requestPasswordReset', 'resetIdentityPassword', 'redeemOwnerRecoveryCode'].includes(op)) {
          const limited = await identity.rate(tx, 'ip:' + ipBucket(http), 30); if (limited) return limited;
        }
        if (opsBusiness) delivery = await opsBusinessOperation(tx, config, req, http);
        else if (config.profile === 'ops') delivery = await opsOperation(tx, config, req, http, dummy);
        else if (['registerIdentity', 'signIn'].includes(op)) delivery = await identity.start(tx, req, http);
        else if (['verifyIdentityChallenge', 'verifyNativeIdentityChallenge'].includes(op)) delivery = await identity.verify(tx, req, http);
        else if (op === 'requestPasswordReset') delivery = await identity.resetRequest(tx, req);
        else if (op === 'resetIdentityPassword') delivery = await identity.reset(tx, req);
        else if (op === 'renewNativeSession') delivery = await identity.renew(tx, req, http);
        else if (op === 'renewCollectorCredential') delivery = await renewCollector(tx, identity, req, http);
        else if (['ingestNotifications', 'reconcileReceipts'].includes(op)) delivery = await collectorOperation(tx, identity, req, http);
        else if (op === 'redeemOwnerRecoveryCode') delivery = await redeemRecovery(tx, identity, req);
        else {
          const actor = await identity.actor(tx, req, http);
          if (['requestOwnerReauthentication', 'verifyOwnerReauthentication'].includes(op)) delivery = await identity.reauth(tx, req, actor);
          else if (['requestDeviceEnrollment', 'registerDevice', 'listDevices', 'revokeDevice', 'requestCollectorCredentialChallenge', 'issueCollectorCredential'].includes(op)) delivery = await deviceOperation(tx, identity, actor, req);
          else if (screenshotOperations.includes(op)) {
            delivery = await screenshotOperation(tx, config, actor, req, recognized ? async () => recognized! : ports.recognizeScreenshot);
          }
          else if (financeOperations.includes(op)) delivery = await financeOperation(tx, config, actor, req);
          else if (businessOperations.includes(op)) delivery = await businessOperation(tx, config, actor, req);
          else if (importOperations.includes(op)) delivery = await importOperation(tx, config, actor, req);
          else if (assistantOperations.includes(op)) delivery = await assistantOperation(tx, config, actor, req, conversation);
          else if (sourceOperations.includes(op)) delivery = await sourceOperation(tx, config, actor, req);
          else if (['createWorkspace', 'listWorkspaces', 'getWorkspace', 'listAccounts', 'getAccount', 'createAccount', 'archiveAccount', 'getCommandOutcome'].includes(op)) delivery = await workspaceOperation(tx, config, actor, req);
          else delivery = await sessionOperation(tx, identity, actor, req, http);
          if (!(delivery instanceof ApiError) && req.mutation && actor.session.kind === 'web' && !['renewSession', 'signOut'].includes(op)) {
            const idleInterval = actor.session.is_sandbox ? '4 hours' : '30 minutes';
            await tx.query("UPDATE fw_auth.sessions SET idle_at=least(absolute_at,clock_timestamp()+$2::interval),expires_at=least(absolute_at,clock_timestamp()+$2::interval) WHERE id=$1 AND NOT revoked", [actor.session.id, idleInterval]);
          }
        }
        if (delivery instanceof ApiError) return delivery;
        // Validate response BEFORE commit, so serializer/schema failures never hide a committed effect.
        return { ...delivery, body: reply(op, req, delivery.data, delivery.version ?? null) };
      }, opsBusiness);
      if (result instanceof ApiError) throw result;
      if (result.mail) await mail.send(result.mail); // Send after commit. A retry reuses the encrypted delivery and provider key.
      if (result.cookies) res.header('Set-Cookie', result.cookies);
      if (config.profile === 'user' && ports.inlineWorkers) {
        if (op === 'startForecastRun' && ports.inlineWorkers.runForecast) {
          await ports.inlineWorkers.runForecast().catch(() => false);
        } else if (['confirmImport', 'ingestNotifications'].includes(op) && ports.inlineWorkers.runIngestion) {
          await ports.inlineWorkers.runIngestion().catch(() => false);
        } else if (['startAgentRun', 'answerAgentRun'].includes(op) && ports.inlineWorkers.runAgent) {
          await ports.inlineWorkers.runAgent().catch(() => false);
        }
      }
      if (Date.now() - lastSweepAt >= sweepIntervalMs) {
        lastSweepAt = Date.now();
        await expireAuthArtifacts(pool, config.profile as 'user' | 'ops').catch(() => {});
      }
      if (['ingestNotifications', 'startForecastRun', 'confirmImport'].includes(op)) res.code(202);
      if (op === 'opsConfirmAction') res.code(202);
      return result.body;
    });
  }
  registerAiChatStreamRoutes(app, { config, pool, identity, authorizeWorkspace, ownedWorkspaceIds });
  registerAiVoiceTtsRoutes(app, { config, pool, identity, authorizeWorkspace, ownedWorkspaceIds });
  registerDataProcessorRoutes(app);
  registerAiPiiShieldRoutes(app, { config, pool, identity, authorizeWorkspace, ownedWorkspaceIds });
  registerAiGovernanceExtendedRoutes(app, { config, pool, identity, authorizeWorkspace, ownedWorkspaceIds });
  registerPersonalDataPortRoutes(app, { config, pool, identity, authorizeWorkspace, loadWorkspaceFacts, ownedWorkspaceIds });
  registerAdminAccessAndSloRoutes(app, { config, pool });
  registerAdminGovernanceRoutes(app, { config });
  registerAdminApprovalAndFlagRoutes(app, { config });
  return app;
}
