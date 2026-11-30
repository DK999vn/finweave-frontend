import { readFile } from 'node:fs/promises';
import { findExpiredFlags } from '../src/platform/feature-flags.ts';
import { FLAG_REGISTRY, type FeatureFlagDefinition } from '../src/platform/flags-registry.ts';

async function main() {
  const customFile = process.argv[2];
  const flags: readonly FeatureFlagDefinition[] = customFile
    ? (JSON.parse(await readFile(customFile, 'utf8')) as FeatureFlagDefinition[])
    : FLAG_REGISTRY;

  const nowOverride = process.env.FW_FLAGS_CHECK_NOW?.trim();
  const nowMs = nowOverride ? Date.parse(nowOverride) : Date.now();
  if (!Number.isFinite(nowMs)) {
    throw Error(`INVALID_FW_FLAGS_CHECK_NOW:${nowOverride}`);
  }

  const expired = findExpiredFlags(flags, nowMs);
  console.log(
    JSON.stringify({
      ok: expired.length === 0,
      checkedCount: flags.length,
      checkedAt: new Date(nowMs).toISOString(),
      expired: expired.map(f => ({ name: f.name, owner: f.owner, expiresAt: f.expiresAt })),
    }),
  );

  if (expired.length > 0) {
    process.exit(1);
  }
}

main().catch(err => {
  console.error(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'CHECK_FAILED' }));
  process.exit(1);
});
