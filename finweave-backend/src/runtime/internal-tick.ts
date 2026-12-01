import type { Pool } from 'pg';
import { equal, sha } from './crypto.ts';
import { expireAuthArtifacts } from './retention.ts';
import { unitOfWork } from './uow.ts';

export const MAX_TICK_BUDGET_MS = 120_000;
export const DEFAULT_OPPORTUNISTIC_SWEEP_INTERVAL_MS = 15 * 60 * 1000;

export interface InlineWorkerRunners {
  runAgent?: () => Promise<boolean>;
  runForecast?: () => Promise<boolean>;
  runProactive?: () => Promise<boolean>;
  runIngestion?: () => Promise<boolean>;
  purgeRetention?: () => Promise<unknown>;
  tickBudgetMs?: number;
  opportunisticSweepIntervalMs?: number;
}

export interface InternalTickSummary {
  ok: true;
  profile: 'user' | 'ops';
  skipped: boolean;
  reason?: 'ALREADY_RUNNING';
  elapsedMs: number;
  budgetMs: number;
  budgetReached: boolean;
  tasks: {
    authExpired: boolean;
    ingestionProcessed: number;
    forecastProcessed: number;
    /** Radar chủ động (M05-T06): đếm riêng, không gộp vào hàng đợi dự báo. */
    proactiveProcessed: number;
    agentProcessed: number;
    retentionPurged: boolean;
  };
}

export type CronAuthResult =
  | { ok: true }
  | { ok: false; status: 401 | 503; code: string };

const activeTicks = new Set<'user' | 'ops'>();

export function verifyCronSecret(
  headerValue: string | string[] | undefined,
  configuredSecret: string | undefined,
): CronAuthResult {
  const secret = configuredSecret?.trim();
  if (!secret) {
    return { ok: false, status: 503, code: 'CRON_SECRET_NOT_CONFIGURED' };
  }
  if (typeof headerValue !== 'string' || !headerValue.trim()) {
    return { ok: false, status: 401, code: 'UNAUTHORIZED' };
  }
  const providedDigest = sha(headerValue.trim());
  const expectedDigest = sha(secret);
  if (!equal(providedDigest, expectedDigest)) {
    return { ok: false, status: 401, code: 'UNAUTHORIZED' };
  }
  return { ok: true };
}

async function expireAuthArtifactsLocked(pool: Pool, profile: 'user' | 'ops'): Promise<boolean> {
  let acquired = false;
  await unitOfWork(pool, async tx => {
    const lock = await tx.one('SELECT pg_try_advisory_xact_lock(hashtextextended($1, 0)) AS acquired', [
      'fw-internal-tick-auth:' + profile,
    ]);
    acquired = Boolean(lock?.acquired);
  });
  if (!acquired) return false;
  await expireAuthArtifacts(pool, profile);
  return true;
}

export async function runInternalTick(
  pool: Pool,
  profile: 'user' | 'ops',
  runners: InlineWorkerRunners = {},
): Promise<InternalTickSummary> {
  const budgetMs = Math.min(MAX_TICK_BUDGET_MS, Math.max(100, runners.tickBudgetMs ?? MAX_TICK_BUDGET_MS));
  const emptyTasks = {
    authExpired: false,
    ingestionProcessed: 0,
    forecastProcessed: 0,
    proactiveProcessed: 0,
    agentProcessed: 0,
    retentionPurged: false,
  };

  if (activeTicks.has(profile)) {
    return {
      ok: true,
      profile,
      skipped: true,
      reason: 'ALREADY_RUNNING',
      elapsedMs: 0,
      budgetMs,
      budgetReached: false,
      tasks: emptyTasks,
    };
  }

  activeTicks.add(profile);
  const startedAt = Date.now();
  const deadline = startedAt + budgetMs;
  const tasks = { ...emptyTasks };

  try {
    if (Date.now() < deadline) {
      tasks.authExpired = await expireAuthArtifactsLocked(pool, profile).catch(() => false);
    }

    if (profile === 'user') {
      if (runners.runIngestion) {
        for (let i = 0; i < 10 && Date.now() < deadline; i++) {
          const ran = await runners.runIngestion().catch(() => false);
          if (!ran) break;
          tasks.ingestionProcessed++;
        }
      }
      if (runners.runForecast) {
        for (let i = 0; i < 3 && Date.now() < deadline; i++) {
          const ran = await runners.runForecast().catch(() => false);
          if (!ran) break;
          tasks.forecastProcessed++;
        }
      }
      if (runners.runProactive && Date.now() < deadline) {
        const ran = await runners.runProactive().catch(() => false);
        if (ran) tasks.proactiveProcessed++;
      }
      if (runners.runAgent) {
        for (let i = 0; i < 5 && Date.now() < deadline; i++) {
          const ran = await runners.runAgent().catch(() => false);
          if (!ran) break;
          tasks.agentProcessed++;
        }
      }
      if (Date.now() < deadline) {
        try {
          if (runners.purgeRetention) {
            await runners.purgeRetention();
          } else {
            await pool.query('SELECT fw_control.purge_runtime_payloads()');
          }
          tasks.retentionPurged = true;
        } catch {
          tasks.retentionPurged = false;
        }
      }
    }

    const elapsedMs = Math.max(0, Date.now() - startedAt);
    return {
      ok: true,
      profile,
      skipped: false,
      elapsedMs,
      budgetMs,
      budgetReached: Date.now() >= deadline,
      tasks,
    };
  } finally {
    activeTicks.delete(profile);
  }
}
