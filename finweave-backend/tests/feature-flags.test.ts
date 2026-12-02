import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { Pool } from 'pg';
import { startCluster } from '../scripts/runtime-cluster.ts';
import {
  bucketForUser,
  DEFAULT_FLAG_CACHE_TTL_MS,
  evaluateFlagRow,
  findExpiredFlags,
  PostgresFeatureFlagClient,
} from '../src/platform/feature-flags.ts';
import { FLAG_REGISTRY } from '../src/platform/flags-registry.ts';

function fakeClock(startMs: number) {
  let current = startMs;
  return {
    nowMs: () => current,
    advance: (ms: number) => {
      current += ms;
    },
  };
}

const execFileAsync = promisify(execFile);
const backendRoot = resolve(import.meta.dirname, '..');

test('P2-10 unit: evaluateFlagRow, deterministic percentage bucketing, and expired flag detection', () => {
  assert.equal(DEFAULT_FLAG_CACHE_TTL_MS, 60_000);

  assert.equal(
    evaluateFlagRow({ name: 'f1', enabled: false, rollout_pct: 100, allowlist_subjects: ['u1'] }, { targetingKey: 'u1' }),
    false,
  );
  assert.equal(
    evaluateFlagRow({ name: 'f1', enabled: true, rollout_pct: 0, allowlist_subjects: ['u1'] }, { targetingKey: 'u1' }),
    true,
  );
  assert.equal(
    evaluateFlagRow({ name: 'f1', enabled: true, rollout_pct: 0, allowlist_subjects: ['u1'] }, { targetingKey: 'u2' }),
    false,
  );

  // Deterministic user bucketing
  const b1 = bucketForUser('new.feature', 'subject-alpha');
  const b2 = bucketForUser('new.feature', 'subject-alpha');
  assert.equal(b1, b2);
  assert.ok(b1 >= 0 && b1 < 100);

  // Expired flag check
  assert.equal(findExpiredFlags(FLAG_REGISTRY, Date.parse('2026-11-29T00:00:00Z')).length, 0);
  const pastDue = findExpiredFlags(FLAG_REGISTRY, Date.parse('2028-01-01T00:00:00Z'));
  assert.equal(pastDue.length, FLAG_REGISTRY.length);
});

test('P2-10 CLI: check-feature-flags.ts exits 0 today and exits 1 when flags expire', async () => {
  const script = resolve(backendRoot, 'scripts/check-feature-flags.ts');
  const okRun = await execFileAsync(process.execPath, [script], {
    env: { ...process.env, FW_FLAGS_CHECK_NOW: '2026-11-29T12:00:00Z' },
  });
  assert.equal(JSON.parse(okRun.stdout).ok, true);

  let exitCode: number | undefined;
  try {
    await execFileAsync(process.execPath, [script], {
      env: { ...process.env, FW_FLAGS_CHECK_NOW: '2028-01-01T00:00:00Z' },
    });
  } catch (err: any) {
    exitCode = err.code;
    const body = JSON.parse(err.stdout);
    assert.equal(body.ok, false);
    assert.ok(body.expired.length > 0);
  }
  assert.equal(exitCode, 1);
});

test('P2-10 PostgreSQL: 020_feature_flags table, 60s cache propagation, allowlist, and static stability', async () => {
  const cluster = await startCluster('p2-10-flags-' + Date.now());
  const userPool = new Pool({ connectionString: cluster.configs.user.databaseUrl, max: 2 });
  userPool.on('error', () => {});

  try {
    const clock = fakeClock(Date.parse('2026-11-29T00:00:00.000Z'));
    const client = new PostgresFeatureFlagClient(userPool, {
      cacheTtlMs: 60_000,
      nowMs: () => clock.nowMs(),
    });

    // Seeded values readable by fw_runtime_user
    assert.equal(await client.isEnabled('ai.assistant.enabled', 'user-1'), true);
    assert.equal(await client.isEnabled('commerce.affiliate.enabled', 'user-1'), false);

    // Least privilege: user runtime cannot mutate fw_ops.feature_flags
    await assert.rejects(
      userPool.query("UPDATE fw_ops.feature_flags SET enabled=false WHERE name='ai.assistant.enabled'"),
      { code: '42501' },
    );

    // Admin/ops toggles flag off -> within 60s cache serves old value, after +61s returns new value
    await cluster.admin.query("UPDATE fw_ops.feature_flags SET enabled=false WHERE name='ai.assistant.enabled'");
    clock.advance(30_000);
    assert.equal(await client.isEnabled('ai.assistant.enabled', 'user-1'), true, 'within 60s TTL cache must serve cached true');

    clock.advance(31_000);
    assert.equal(await client.isEnabled('ai.assistant.enabled', 'user-1'), false, 'after 60s TTL flag toggle must take effect');

    // Allowlist check after next TTL window
    await cluster.admin.query(
      "UPDATE fw_ops.feature_flags SET enabled=true, rollout_pct=0, allowlist_subjects=ARRAY['beta-tester'] WHERE name='commerce.affiliate.enabled'",
    );
    clock.advance(61_000);
    assert.equal(await client.isEnabled('commerce.affiliate.enabled', 'beta-tester'), true);
    assert.equal(await client.isEnabled('commerce.affiliate.enabled', 'regular-user'), false);

    // Static stability: if DB query fails after cache warm, last cached value is still returned without throwing
    const flakyClock = fakeClock(Date.parse('2026-11-29T01:00:00.000Z'));
    let shouldFail = false;
    const flakyPool = {
      query: async (...args: any[]) => {
        if (shouldFail) throw new Error('DB_UNREACHABLE');
        return (userPool.query as any)(...args);
      },
    } as unknown as Pool;
    const resilientClient = new PostgresFeatureFlagClient(flakyPool, {
      cacheTtlMs: 1000,
      nowMs: () => flakyClock.nowMs(),
    });
    assert.equal(await resilientClient.isEnabled('commerce.affiliate.enabled', 'beta-tester'), true);
    shouldFail = true;
    flakyClock.advance(5000);
    assert.equal(await resilientClient.isEnabled('commerce.affiliate.enabled', 'beta-tester'), true);
  } finally {
    await userPool.end();
    await cluster.stop();
  }
});
