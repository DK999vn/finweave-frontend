import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { buildExternalClusterDbName, isExternalClusterMode } from '../scripts/runtime-cluster.ts';

const repoRoot = resolve(import.meta.dirname, '..', '..');

test('P1-01: docker-compose pins postgres:18.7-alpine and grafana/alloy digest', async () => {
  const compose = await readFile(resolve(repoRoot, 'docker-compose.yml'), 'utf8');
  assert.doesNotMatch(compose, /postgres:16/);
  assert.match(compose, /image:\s*postgres:18\.7-alpine@sha256:[0-9a-f]{64}/);
  assert.match(compose, /finweave_pgdata:\/var\/lib\/postgresql(?!\/data)/);
  assert.doesNotMatch(compose, /grafana\/alloy:latest/);
  assert.match(compose, /image:\s*grafana\/alloy:v\d+\.\d+\.\d+@sha256:[0-9a-f]{64}/);
});

test('P1-01: verify.yml uses ubuntu-latest + postgres:18 service container without embedded shim, Windows nightly only', async () => {
  const wf = await readFile(resolve(repoRoot, '.github/workflows/verify.yml'), 'utf8');
  assert.doesNotMatch(wf, /postgresql-16/);
  assert.doesNotMatch(wf, /@embedded-postgres\/windows-x64/);
  assert.match(wf, /runs-on:\s*ubuntu-latest/);
  assert.match(wf, /postgres:18\.7-alpine@sha256:[0-9a-f]{64}/);
  assert.match(wf, /FINWEAVE_PG_ADMIN_URL:/);
  assert.match(wf, /windows-nightly:\s*\r?\n[\s\S]*if:\s*github\.event_name == 'schedule' \|\| github\.event_name == 'workflow_dispatch'\s*\r?\n\s*runs-on:\s*windows-latest/);
});

test('P1-01: runtime-cluster loads @embedded-postgres lazily and builds safe external DB names', async () => {
  const src = await readFile(resolve(repoRoot, 'finweave-backend/scripts/runtime-cluster.ts'), 'utf8');
  assert.doesNotMatch(src, /^import\s+.*from\s+['"]@embedded-postgres\/windows-x64['"]/m);
  assert.match(src, /await\s+import\(['"]@embedded-postgres\/windows-x64['"]\)/);

  const dbName = buildExternalClusterDbName('M0-Data Hygiene / Test!');
  assert.match(dbName, /^fw_ci_[a-z0-9_]+_[0-9a-f]{8}$/);
  assert.ok(dbName.length <= 50);

  assert.equal(isExternalClusterMode({} as NodeJS.ProcessEnv), false);
  assert.equal(
    isExternalClusterMode({ FINWEAVE_PG_ADMIN_URL: 'postgresql://fw_ci:pw@127.0.0.1:5432/postgres' } as NodeJS.ProcessEnv),
    true,
  );
});
