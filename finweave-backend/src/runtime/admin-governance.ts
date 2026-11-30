import type { FastifyInstance } from 'fastify';
import { verifyCloudflareAccessHeaders } from './admin-access-slo.ts';

export interface OpsAiControlsState {
  switches: {
    ai: boolean;
    ocr: boolean;
    voice: boolean;
    sandbox: boolean;
    shopping: boolean;
  };
  quotaPerMin: number;
  cooldownSec: number;
  updatedAtIso: string;
  propagationMaxSec: 60;
}

export interface OpsSourceStatus {
  id: string;
  kind: 'price' | 'ocr';
  version: string;
  enabled: boolean;
  lastError: string | null;
  preservedHistoricalRecords: number;
}

export interface OpsJobRecord {
  id: string;
  type: 'ingestion' | 'price_refresh' | 'forecast' | 'agent' | 'retention';
  status: 'queued' | 'running' | 'failed' | 'succeeded';
  attempts: number;
  leaseOwner: string | null;
  leaseUntilIso: string | null;
}

const aiControls: OpsAiControlsState = {
  switches: { ai: true, ocr: true, voice: true, sandbox: true, shopping: true },
  quotaPerMin: 60,
  cooldownSec: 5,
  updatedAtIso: new Date().toISOString(),
  propagationMaxSec: 60,
};

const opsSources: OpsSourceStatus[] = [
  { id: 'sjc-gold-feed', kind: 'price', version: 'v2.1', enabled: true, lastError: null, preservedHistoricalRecords: 1420 },
  { id: 'ocr-gemini-receipt', kind: 'ocr', version: 'v3.0', enabled: true, lastError: null, preservedHistoricalRecords: 380 },
];

const opsJobs: OpsJobRecord[] = [
  { id: 'job-ocr-101', type: 'ingestion', status: 'failed', attempts: 2, leaseOwner: null, leaseUntilIso: null },
  { id: 'job-prc-102', type: 'price_refresh', status: 'succeeded', attempts: 1, leaseOwner: null, leaseUntilIso: null },
];

const retryIdempotencySet = new Map<string, OpsJobRecord>();

export function getOpsAiControlsState(): OpsAiControlsState {
  return aiControls;
}

export function registerAdminGovernanceRoutes(
  app: FastifyInstance,
  deps: { config: { profile: string; mode?: string } },
): void {
  const isProd = deps.config.mode === 'production';

  app.get('/v2/ops/ai-controls', async (http, res) => {
    const cf = verifyCloudflareAccessHeaders(http, { isProduction: isProd });
    if (!cf.allowed) return res.code(403).send({ ok: false, code: cf.reason });
    return {
      controls: aiControls,
      providers: [
        { name: 'Gemini 2.5 Flash', calls24h: 1240, costUsd: 1.8, errorCount: 2 },
        { name: 'Groq Whisper', calls24h: 190, costUsd: 0.4, errorCount: 1 },
        { name: 'Azure Speech F0', calls24h: 110, costUsd: 0.0, errorCount: 0 },
      ],
    };
  });

  app.put('/v2/ops/ai-controls', async (http, res) => {
    const cf = verifyCloudflareAccessHeaders(http, { isProduction: isProd });
    if (!cf.allowed) return res.code(403).send({ ok: false, code: cf.reason });
    const b = (http.body ?? {}) as Partial<OpsAiControlsState> & { switches?: Partial<OpsAiControlsState['switches']> };
    if (b.switches) aiControls.switches = { ...aiControls.switches, ...b.switches };
    if (typeof b.quotaPerMin === 'number') aiControls.quotaPerMin = Math.max(1, Math.min(500, Math.round(b.quotaPerMin)));
    if (typeof b.cooldownSec === 'number') aiControls.cooldownSec = Math.max(0, Math.min(300, Math.round(b.cooldownSec)));
    aiControls.updatedAtIso = new Date().toISOString();
    return { updated: true, controls: aiControls };
  });

  app.get('/v2/ops/sources', async (http, res) => {
    const cf = verifyCloudflareAccessHeaders(http, { isProduction: isProd });
    if (!cf.allowed) return res.code(403).send({ ok: false, code: cf.reason });
    return { sources: opsSources };
  });

  app.put('/v2/ops/sources/:id/toggle', async (http, res) => {
    const cf = verifyCloudflareAccessHeaders(http, { isProduction: isProd });
    if (!cf.allowed) return res.code(403).send({ ok: false, code: cf.reason });
    const p = (http.params ?? {}) as { id?: string };
    const b = (http.body ?? {}) as { enabled?: boolean; confirmed?: boolean };
    if (!b.confirmed) return res.code(400).send({ error: 'CONFIRMATION_REQUIRED' });
    const src = opsSources.find((s) => s.id === p.id);
    if (!src) return res.code(404).send({ error: 'SOURCE_NOT_FOUND' });
    src.enabled = Boolean(b.enabled);
    return { updated: true, source: src, preservedHistoricalResults: true };
  });

  app.get('/v2/ops/jobs', async (http, res) => {
    const cf = verifyCloudflareAccessHeaders(http, { isProduction: isProd });
    if (!cf.allowed) return res.code(403).send({ ok: false, code: cf.reason });
    const q = (http.query ?? {}) as { status?: string; type?: string };
    const items = opsJobs.filter((j) => (!q.status || j.status === q.status) && (!q.type || j.type === q.type));
    return { jobs: items };
  });

  app.post('/v2/ops/jobs/:id/retry', async (http, res) => {
    const cf = verifyCloudflareAccessHeaders(http, { isProduction: isProd });
    if (!cf.allowed) return res.code(403).send({ ok: false, code: cf.reason });
    const p = (http.params ?? {}) as { id?: string };
    const b = (http.body ?? {}) as { retryKey?: string };
    const key = String(b.retryKey ?? p.id ?? '');
    const cached = retryIdempotencySet.get(key);
    if (cached) return { retried: true, idempotentReplay: true, job: cached };
    const job = opsJobs.find((j) => j.id === p.id);
    if (!job) return res.code(404).send({ error: 'JOB_NOT_FOUND' });
    if (job.leaseUntilIso && Date.now() < Date.parse(job.leaseUntilIso)) {
      return res.code(409).send({ error: 'JOB_LEASE_ACTIVE' });
    }
    job.status = 'queued';
    job.attempts += 1;
    retryIdempotencySet.set(key, { ...job });
    return { retried: true, idempotentReplay: false, job };
  });
}
