// P1-06: Kiem cu phap, tinh idempotent (chay 2 lan lien tiep khong loi), WIF condition va quyen toi thieu cua infra/gcp/bootstrap.sh.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { root } from '../src/pins.ts';

const execFileAsync = promisify(execFile);
const scriptPath = resolve(root, 'infra/gcp/bootstrap.sh');

function resolveBashExecutable(): string {
  if (process.platform === 'win32') {
    const gitBash = 'C:\\Program Files\\Git\\bin\\bash.exe';
    if (existsSync(gitBash)) return gitBash;
  }
  return 'bash';
}

function toPosixPath(p: string): string {
  if (process.platform !== 'win32') return p;
  return p.replace(/^([A-Za-z]):\\/, (_, drive: string) => `/${drive.toLowerCase()}/`).replace(/\\/g, '/');
}

const bashExe = resolveBashExecutable();

test('P1-06: bootstrap.sh dung LF, hop le cu phap bash va tuan thu WIF/IAM/labels', async () => {
  const raw = await readFile(scriptPath, 'utf8');
  assert.equal(raw.includes('\r\n'), false, 'bootstrap.sh must use LF line endings');

  await execFileAsync(bashExe, ['-n', toPosixPath(scriptPath)]);

  assert.match(raw, /set -euo pipefail/);
  assert.match(raw, /assertion\.repository=='\$\{GITHUB_REPO\}'/);
  assert.match(raw, /assertion\.ref=='refs\/heads\/\$\{GITHUB_BRANCH\}'/);
  assert.match(raw, /assertion\.environment=='\$\{GITHUB_ENV\}'/);
  assert.match(raw, /run\.services\.get,run\.services\.update/);
  assert.match(raw, /app=finweave,env=prod,component=/);
  assert.doesNotMatch(raw, /roles\/owner|roles\/editor/);
  assert.doesNotMatch(raw, /secret-value|private_key_id|BEGIN PRIVATE KEY/i);
});

test('P1-06: bootstrap.sh chay 2 lan lien tiep thanh cong voi fake gcloud kiem idempotency', async () => {
  const scratch = await mkdtemp(resolve(tmpdir(), 'fw-bootstrap-test-'));
  try {
    const stateFile = resolve(scratch, 'state.txt');
    const logFile = resolve(scratch, 'calls.log');
    const fakeGcloud = resolve(scratch, 'gcloud');

    await writeFile(stateFile, '', 'utf8');
    await writeFile(logFile, '', 'utf8');

    const shim = [
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      'STATE_FILE="${FAKE_GCLOUD_STATE:?}"',
      'LOG_FILE="${FAKE_GCLOUD_LOG:?}"',
      'printf "%s\\n" "$*" >> "$LOG_FILE"',
      'has_key() { grep -Fxq "$1" "$STATE_FILE"; }',
      'add_key() {',
      '  if has_key "$1"; then',
      '    echo "ERROR: duplicate create for $1" >&2',
      '    exit 1',
      '  fi',
      '  printf "%s\\n" "$1" >> "$STATE_FILE"',
      '}',
      'case "${1:-}:${2:-}:${3:-}" in',
      '  services:enable:*) exit 0 ;;',
      '  projects:describe:*) echo "123456789012"; exit 0 ;;',
      '  projects:add-iam-policy-binding:*) exit 0 ;;',
      '  artifacts:repositories:describe)',
      '    has_key "ar:$4" && exit 0 || exit 1 ;;',
      '  artifacts:repositories:create)',
      '    add_key "ar:$4"; exit 0 ;;',
      '  artifacts:repositories:update|artifacts:repositories:set-cleanup-policies|artifacts:repositories:add-iam-policy-binding)',
      '    exit 0 ;;',
      '  iam:service-accounts:describe)',
      '    has_key "sa:$4" && exit 0 || exit 1 ;;',
      '  iam:service-accounts:create)',
      '    add_key "sa:$4@finweave-run.iam.gserviceaccount.com"; exit 0 ;;',
      '  iam:service-accounts:add-iam-policy-binding)',
      '    exit 0 ;;',
      '  iam:roles:describe)',
      '    has_key "role:$4" && exit 0 || exit 1 ;;',
      '  iam:roles:create)',
      '    add_key "role:$4"; exit 0 ;;',
      '  iam:roles:update)',
      '    exit 0 ;;',
      '  iam:workload-identity-pools:describe)',
      '    has_key "wifpool:$4" && exit 0 || exit 1 ;;',
      '  iam:workload-identity-pools:create)',
      '    add_key "wifpool:$4"; exit 0 ;;',
      '  secrets:describe:*)',
      '    has_key "secret:$3" && exit 0 || exit 1 ;;',
      '  secrets:create:*)',
      '    add_key "secret:$3"; exit 0 ;;',
      '  secrets:add-iam-policy-binding:*)',
      '    exit 0 ;;',
      '  pubsub:topics:describe)',
      '    has_key "topic:$4" && exit 0 || exit 1 ;;',
      '  pubsub:topics:create)',
      '    add_key "topic:$4"; exit 0 ;;',
      '  scheduler:jobs:describe)',
      '    has_key "sched:$4" && exit 0 || exit 1 ;;',
      '  scheduler:jobs:create)',
      '    add_key "sched:$5"; exit 0 ;;',
      '  scheduler:jobs:update)',
      '    exit 0 ;;',
      '  run:services:describe|run:jobs:describe)',
      '    exit 1 ;;',
      'esac',
      'case "${1:-}:${2:-}:${3:-}:${4:-}" in',
      '  iam:workload-identity-pools:providers:describe)',
      '    has_key "wifprov:$5" && exit 0 || exit 1 ;;',
      '  iam:workload-identity-pools:providers:create-oidc)',
      '    add_key "wifprov:$5"; exit 0 ;;',
      '  iam:workload-identity-pools:providers:update-oidc)',
      '    exit 0 ;;',
      'esac',
      'echo "Unhandled fake gcloud invocation: $*" >&2',
      'exit 2',
      '',
    ].join('\n');

    await writeFile(fakeGcloud, shim, 'utf8');
    if (process.platform !== 'win32') await chmod(fakeGcloud, 0o755);

    const posixScratch = toPosixPath(scratch);
    const posixScript = toPosixPath(scriptPath);
    const cmd = `export PATH="${posixScratch}:$PATH"; bash "${posixScript}" && bash "${posixScript}"`;

    const result = await execFileAsync(bashExe, ['-c', cmd], {
      env: {
        ...process.env,
        FAKE_GCLOUD_STATE: toPosixPath(stateFile),
        FAKE_GCLOUD_LOG: toPosixPath(logFile),
      },
    });

    const state = (await readFile(stateFile, 'utf8')).trim().split(/\r?\n/);
    const calls = await readFile(logFile, 'utf8');

    for (const sa of [
      'fw-user-rt',
      'fw-ops-rt',
      'fw-backup-rt',
      'edge-invoker',
      'deployer',
      'grafana-reader',
      'budget-guard',
    ]) {
      assert.ok(state.includes(`sa:${sa}@finweave-run.iam.gserviceaccount.com`), `Missing SA ${sa}`);
    }
    for (const sec of [
      'fw-user-config',
      'fw-user-providers',
      'fw-data-encryption-key',
      'fw-ops-config',
      'fw-edge-secret',
      'fw-cron-secret',
      'fw-backup-config',
    ]) {
      assert.ok(state.includes(`secret:${sec}`), `Missing secret shell ${sec}`);
    }
    assert.ok(state.includes('ar:finweave'));
    assert.ok(state.includes('role:finweaveBudgetGuard'));
    assert.ok(state.includes('wifpool:github-actions'));
    assert.ok(state.includes('wifprov:github-oidc'));
    assert.ok(state.includes('topic:fw-budget-alerts'));
    assert.ok(state.includes('sched:fw-backup-nightly'));
    assert.ok(state.includes('sched:fw-backup-restore-drill'));

    assert.match(result.stdout, /Bootstrap completed cleanly/);
    assert.match(calls, /set-cleanup-policies finweave/);
    assert.match(calls, /providers update-oidc github-oidc/);
    assert.match(calls, /scheduler jobs update http fw-backup-nightly/);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});
