// P0-03 (G-02): ở production, thiếu khóa mã hóa trường nhạy cảm thì không khởi động; không bao giờ lưu bản rõ.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { loadConfig, requireDataEncryptionKey } from '../src/runtime/config.ts';
import { decryptSensitiveField, sealAuditSummary } from '../src/runtime/data-governance.ts';

const HEX_KEY = randomBytes(32).toString('hex');
const key = () => randomBytes(32).toString('base64url');

async function withEnv<T>(patch: Record<string, string | undefined>, fn: () => Promise<T> | T): Promise<T> {
  const saved = Object.fromEntries(Object.keys(patch).map(k => [k, process.env[k]]));
  for (const [k, v] of Object.entries(patch)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  try { return await fn(); } finally {
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
}

async function secretFile(profile: 'user' | 'ops' | 'agent', local = false): Promise<{ path: string; cleanup: () => Promise<void> }> {
  const dir = await mkdtemp(join(tmpdir(), 'fw-p003-'));
  const path = join(dir, 'secret.json');
  const host = local ? '127.0.0.1' : 'db.example.test';
  await writeFile(path, JSON.stringify({
    profile, databaseUrl: `postgresql://u@${host}/fw`, origin: local ? 'http://127.0.0.1:4310' : 'https://finweave.pages.dev',
    pepper: key(), replayKey: key(), recoveryEpoch: 0, local,
    ...(profile === 'ops' ? { opsBusinessDatabaseUrl: `postgresql://o@${host}/fw_ops`, factorKey: key() } : {}),
  }));
  return { path, cleanup: () => rm(dir, { recursive: true, force: true }) };
}

// FW_EDGE_SHARED_SECRET: production bắt buộc từ P1-10; đặt sẵn để test chỉ kiểm khóa dữ liệu (P0-03).
const clean = { FW_CORS_ORIGIN: undefined, FW_BIND_HOST: undefined, FW_MODEL_MANIFEST: undefined, FW_EDGE_SHARED_SECRET: 'e'.repeat(40) };

test('production user thiếu hoặc khóa yếu → loadConfig dừng với mã rõ', async () => {
  const s = await secretFile('user');
  try {
    const base = { ...clean, FW_PROFILE: 'user', FW_MODE: 'production', FW_SECRET_FILE: s.path };
    await withEnv({ ...base, FW_DATA_ENCRYPTION_KEY: undefined }, () => assert.rejects(loadConfig(), /^Error: DATA_ENCRYPTION_KEY_REQUIRED$/));
    await withEnv({ ...base, FW_DATA_ENCRYPTION_KEY: '   ' }, () => assert.rejects(loadConfig(), /DATA_ENCRYPTION_KEY_REQUIRED/));
    await withEnv({ ...base, FW_DATA_ENCRYPTION_KEY: 'short-passphrase' }, () => assert.rejects(loadConfig(), /DATA_ENCRYPTION_KEY_WEAK/));
    const ok = await withEnv({ ...base, FW_DATA_ENCRYPTION_KEY: HEX_KEY }, () => loadConfig());
    assert.equal(ok.profile, 'user');
  } finally { await s.cleanup(); }
});

test('profile agent ở production cũng cần khóa; ops thì không (không ghi dữ liệu người dùng)', async () => {
  const agent = await secretFile('agent'), ops = await secretFile('ops');
  try {
    await withEnv({ ...clean, FW_PROFILE: 'agent', FW_MODE: 'production', FW_SECRET_FILE: agent.path, FW_DATA_ENCRYPTION_KEY: undefined }, () => assert.rejects(loadConfig(), /DATA_ENCRYPTION_KEY_REQUIRED/));
    const cfg = await withEnv({ ...clean, FW_PROFILE: 'ops', FW_MODE: 'production', FW_SECRET_FILE: ops.path, FW_DATA_ENCRYPTION_KEY: undefined }, () => loadConfig());
    assert.equal(cfg.profile, 'ops');
  } finally { await agent.cleanup(); await ops.cleanup(); }
});

test('synthetic-local không bắt buộc khóa', async () => {
  const s = await secretFile('user', true);
  try {
    const cfg = await withEnv({ ...clean, FW_PROFILE: 'user', FW_MODE: 'synthetic-local', FW_SECRET_FILE: s.path, FW_DATA_ENCRYPTION_KEY: undefined }, () => loadConfig());
    assert.equal(cfg.mode, 'synthetic-local');
  } finally { await s.cleanup(); }
});

test('khởi động main.ts ở production thiếu khóa: process dừng, mã 78, in DATA_ENCRYPTION_KEY_REQUIRED, chưa chạm DB', async () => {
  const s = await secretFile('user');
  try {
    const run = spawnSync(process.execPath, ['src/runtime/main.ts'], {
      cwd: join(import.meta.dirname, '..'), encoding: 'utf8', timeout: 60000,
      env: { PATH: process.env.PATH ?? '', SystemRoot: process.env.SystemRoot ?? '', FW_PROFILE: 'user', FW_MODE: 'production', FW_SECRET_FILE: s.path },
    });
    assert.equal(run.status, 78, run.stderr);
    assert.match(run.stderr, /"safeCode":"DATA_ENCRYPTION_KEY_REQUIRED"/);
    assert.doesNotMatch(run.stderr, /db\.example\.test|secret\.json/);
  } finally { await s.cleanup(); }
});

test('requireDataEncryptionKey nhận 64 hex hoặc chuỗi ≥ 32 ký tự', () => {
  assert.doesNotThrow(() => requireDataEncryptionKey(HEX_KEY));
  assert.doesNotThrow(() => requireDataEncryptionKey(randomBytes(32).toString('base64url')));
  assert.throws(() => requireDataEncryptionKey(undefined), /REQUIRED/);
  assert.throws(() => requireDataEncryptionKey('0123456789abcdef'), /WEAK/);
});

test('sealAuditSummary: production thiếu khóa → ném lỗi, không trả bản rõ; có khóa → bản mã', async () => {
  await withEnv({ FW_MODE: 'production', FW_DATA_ENCRYPTION_KEY: undefined }, () => {
    assert.throws(() => sealAuditSummary('Rút đồng ý: phân tích giao dịch', 'WS-P003'), /FW_DATA_ENCRYPTION_KEY_MISSING/);
  });
  await withEnv({ FW_MODE: 'production', FW_DATA_ENCRYPTION_KEY: HEX_KEY }, () => {
    const sealed = sealAuditSummary('Rút đồng ý: phân tích giao dịch', 'WS-P003');
    assert.match(sealed, /^aes256gcm:/);
    assert.equal(decryptSensitiveField(sealed, 'WS-P003'), 'Rút đồng ý: phân tích giao dịch');
  });
  await withEnv({ FW_MODE: 'synthetic-local', FW_DATA_ENCRYPTION_KEY: undefined }, () => {
    assert.equal(sealAuditSummary('local', 'WS-P003'), 'local');
  });
});
