import { createHash } from 'node:crypto';
import type { Pool } from 'pg';
import { FLAG_DEFAULTS } from './flags-registry.ts';

export const DEFAULT_FLAG_CACHE_TTL_MS = 60_000;

export interface FeatureFlagEvaluationContext {
  readonly targetingKey?: string;
  readonly workspaceId?: string;
}

export interface FeatureFlagProvider {
  getBooleanValue(flag: string, defaultValue: boolean, ctx?: FeatureFlagEvaluationContext): Promise<boolean>;
}

export interface FeatureFlagRow {
  readonly name: string;
  readonly enabled: boolean;
  readonly rollout_pct: number;
  readonly allowlist_subjects: readonly string[];
  readonly owner: string;
  readonly expires_at: string | Date;
}

export function bucketForUser(flagName: string, subjectKey: string): number {
  const hash = createHash('sha256').update(`${flagName}:${subjectKey}`).digest();
  return hash.readUInt32BE(0) % 100;
}

export function evaluateFlagRow(
  row: Pick<FeatureFlagRow, 'name' | 'enabled' | 'rollout_pct' | 'allowlist_subjects'>,
  ctx?: FeatureFlagEvaluationContext,
): boolean {
  if (!row.enabled) return false;
  const key = ctx?.targetingKey?.trim();
  if (key && Array.isArray(row.allowlist_subjects) && row.allowlist_subjects.includes(key)) {
    return true;
  }
  const pct = Number(row.rollout_pct ?? 0);
  if (pct >= 100) return true;
  if (pct <= 0) return false;
  return bucketForUser(row.name, key ?? '') < pct;
}

export function findExpiredFlags<T extends { readonly name: string; readonly expiresAt: string }>(
  flags: readonly T[],
  nowMs: number = Date.now(),
): T[] {
  return flags.filter(f => {
    const exp = Date.parse(f.expiresAt);
    return !Number.isFinite(exp) || exp <= nowMs;
  });
}

export class PostgresFeatureFlagClient implements FeatureFlagProvider {
  private readonly pool: Pool;
  private readonly cacheTtlMs: number;
  private readonly nowMs: () => number;
  private readonly defaults: Readonly<Record<string, boolean>>;
  private cache = new Map<string, FeatureFlagRow>();
  private lastLoadedAt = -Infinity;
  private inflight: Promise<void> | null = null;

  constructor(
    pool: Pool,
    opts: {
      cacheTtlMs?: number;
      nowMs?: () => number;
      defaults?: Readonly<Record<string, boolean>>;
    } = {},
  ) {
    this.pool = pool;
    this.cacheTtlMs = Math.max(0, opts.cacheTtlMs ?? DEFAULT_FLAG_CACHE_TTL_MS);
    this.nowMs = opts.nowMs ?? (() => Date.now());
    this.defaults = opts.defaults ?? FLAG_DEFAULTS;
  }

  private async ensureFresh(): Promise<void> {
    const now = this.nowMs();
    if (this.lastLoadedAt !== -Infinity && now - this.lastLoadedAt < this.cacheTtlMs) {
      return;
    }
    if (this.inflight) {
      await this.inflight;
      return;
    }
    this.inflight = (async () => {
      try {
        const res = await this.pool.query<FeatureFlagRow>(
          'SELECT name, enabled, rollout_pct, allowlist_subjects, owner, expires_at FROM fw_ops.feature_flags',
        );
        const next = new Map<string, FeatureFlagRow>();
        for (const row of res.rows) {
          next.set(row.name, row);
        }
        this.cache = next;
        this.lastLoadedAt = this.nowMs();
      } catch {
        // Static stability per reliability-release-compliance.md §1.3:
        // keep last known cached flags or registry defaults when DB is temporarily unreachable.
      }
    })().finally(() => {
      this.inflight = null;
    });
    await this.inflight;
  }

  async isEnabled(flag: string, user?: string | FeatureFlagEvaluationContext): Promise<boolean> {
    const ctx: FeatureFlagEvaluationContext | undefined =
      typeof user === 'string' ? { targetingKey: user } : user;
    const fallback = this.defaults[flag] ?? false;
    return this.getBooleanValue(flag, fallback, ctx);
  }

  async getBooleanValue(
    flag: string,
    defaultValue: boolean,
    ctx?: FeatureFlagEvaluationContext,
  ): Promise<boolean> {
    await this.ensureFresh();
    const row = this.cache.get(flag);
    if (!row) return defaultValue;
    return evaluateFlagRow(row, ctx);
  }
}
