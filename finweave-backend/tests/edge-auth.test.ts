// P1-10 (G-D-05): ở production backend chỉ nhận request đi qua gateway (X-FW-Edge-Auth), trừ /health;
// lúc đổi secret chấp nhận cả giá trị mới lẫn cũ; thiếu secret thì không khởi động.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Pool } from 'pg';
import { buildApp } from '../src/runtime/app.ts';
import { clientIp } from '../src/runtime/client-ip.ts';
import { loadConfig, type Config } from '../src/runtime/config.ts';
import { edgeSecrets, isEdgeAuthExempt, matchesEdgeSecret } from '../src/runtime/edge-auth.ts';

const CURRENT = 'c'.repeat(40);
const PREVIOUS = 'p'.repeat(40);

async function withEnv<T>(vars: Record<string, string | undefined>, fn: () => Promise<T> | T): Promise<T> {
  const saved = Object.fromEntries(Object.keys(process.env).filter(k => k.startsWith('FW_')).map(k => [k, process.env[k]]));
  for (const k of Object.keys(saved)) delete process.env[k];
  for (const [k, v] of Object.entries(vars)) if (v !== undefined) process.env[k] = v;
  try {
    return await fn();
  } finally {
    for (const k of Object.keys(process.env).filter(k => k.startsWith('FW_'))) delete process.env[k];
    Object.assign(process.env, saved);
  }
}

test('edgeSecrets: chỉ nhận secret đủ 32 ký tự, mới trước cũ sau; so khớp cả hai', () => {
  assert.deepEqual(edgeSecrets({ FW_EDGE_SHARED_SECRET: CURRENT, FW_EDGE_SHARED_SECRET_PREVIOUS: PREVIOUS }), [CURRENT, PREVIOUS]);
  assert.deepEqual(edgeSecrets({ FW_EDGE_SHARED_SECRET: 'short', FW_EDGE_SHARED_SECRET_PREVIOUS: PREVIOUS }), [PREVIOUS]);
  assert.deepEqual(edgeSecrets({}), []);
  assert.equal(matchesEdgeSecret(CURRENT, [CURRENT, PREVIOUS]), true);
  assert.equal(matchesEdgeSecret(PREVIOUS, [CURRENT, PREVIOUS]), true);
  assert.equal(matchesEdgeSecret('x'.repeat(40), [CURRENT, PREVIOUS]), false);
  assert.equal(matchesEdgeSecret('', [CURRENT]), false);
  assert.equal(isEdgeAuthExempt('/health'), true);
  assert.equal(isEdgeAuthExempt('/health?probe=1'), true);
  assert.equal(isEdgeAuthExempt('/ready'), false);
  assert.equal(isEdgeAuthExempt('/internal/tick'), false);
});

test('clientIp: local chỉ tin từ loopback; production (Cloud Run) tin khi X-FW-Edge-Auth hợp lệ, kể cả secret cũ', async () => {
  const edge = { 'x-fw-edge-auth': CURRENT, 'x-fw-client-ip': '203.0.113.9' };
  await withEnv({ FW_EDGE_SHARED_SECRET: CURRENT, FW_EDGE_SHARED_SECRET_PREVIOUS: PREVIOUS }, () => {
    assert.equal(clientIp({ ip: '127.0.0.1', headers: edge }), '203.0.113.9');
    assert.equal(clientIp({ ip: '198.51.100.4', headers: edge }), '198.51.100.4', 'local: chỉ tin từ loopback');
  });
  await withEnv({ FW_MODE: 'production', FW_EDGE_SHARED_SECRET: CURRENT, FW_EDGE_SHARED_SECRET_PREVIOUS: PREVIOUS }, () => {
    assert.equal(clientIp({ ip: '169.254.1.1', headers: edge }), '203.0.113.9');
    assert.equal(clientIp({ ip: '169.254.1.1', headers: { ...edge, 'x-fw-edge-auth': PREVIOUS } }), '203.0.113.9');
    assert.equal(clientIp({ ip: '169.254.1.1', headers: { ...edge, 'x-fw-edge-auth': 'wrong' } }), '169.254.1.1');
  });
});

test('loadConfig: production thiếu FW_EDGE_SHARED_SECRET thì dừng; có thì mang secret (mới, cũ); local thì không bắt buộc', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'fw-edge-config-'));
  const file = join(dir, 'config.json');
  const secret = (local: boolean, origin: string, db: string) => JSON.stringify({
    profile: 'user', databaseUrl: db, origin, recoveryEpoch: 0, local,
    pepper: randomBytes(32).toString('base64url'), replayKey: randomBytes(32).toString('base64url'),
  });
  const prod = { FW_PROFILE: 'user', FW_MODE: 'production', FW_SECRET_FILE: file, FW_DATA_ENCRYPTION_KEY: randomBytes(32).toString('hex') };
  try {
    await writeFile(file, secret(false, 'https://app.example.test', 'postgresql://u:p@db.example.test/fw'));
    await withEnv(prod, () => assert.rejects(loadConfig(), /EDGE_SHARED_SECRET_REQUIRED/));
    await withEnv({ ...prod, FW_EDGE_SHARED_SECRET: 'too-short' }, () => assert.rejects(loadConfig(), /EDGE_SHARED_SECRET_REQUIRED/));
    const loaded = await withEnv({ ...prod, FW_EDGE_SHARED_SECRET: CURRENT, FW_EDGE_SHARED_SECRET_PREVIOUS: PREVIOUS }, () => loadConfig());
    assert.deepEqual(loaded.edgeSecrets, [CURRENT, PREVIOUS]);

    await writeFile(file, secret(true, 'http://127.0.0.1:4310', 'postgresql://u:p@127.0.0.1:5432/fw'));
    const local = await withEnv({ FW_PROFILE: 'user', FW_MODE: 'synthetic-local', FW_SECRET_FILE: file }, () => loadConfig());
    assert.equal(local.edgeSecrets, undefined);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('buildApp production: /health mở cho probe; mọi đường khác cần X-FW-Edge-Auth (mới hoặc cũ)', async () => {
  const pool = new Pool({ connectionString: 'postgresql://u:p@127.0.0.1:1/none', connectionTimeoutMillis: 200 });
  pool.on('error', () => {});
  const base: Config = {
    profile: 'user', mode: 'production', databaseUrl: 'postgresql://u:p@127.0.0.1:1/none', origin: 'https://app.example.test',
    pepper: randomBytes(32), replayKey: randomBytes(32), recoveryEpoch: 0, local: false,
  };
  const prodApp = await buildApp({ ...base, edgeSecrets: [CURRENT, PREVIOUS] }, pool, { async send() {} });
  const localApp = await buildApp({ ...base, mode: 'synthetic-local', origin: 'http://127.0.0.1:4310', local: true }, pool, { async send() {} });
  try {
    const get = (app: typeof prodApp, url: string, auth?: string) =>
      app.inject({ method: 'GET', url, headers: auth ? { 'x-fw-edge-auth': auth } : {} });
    assert.equal((await get(prodApp, '/health')).statusCode, 200);
    const denied = await get(prodApp, '/version');
    assert.equal(denied.statusCode, 401);
    assert.deepEqual(denied.json(), { error: 'EDGE_AUTH_REQUIRED' });
    assert.equal((await get(prodApp, '/version', 'wrong')).statusCode, 401);
    assert.equal((await prodApp.inject({ method: 'POST', url: '/internal/tick' })).statusCode, 401);
    assert.equal((await get(prodApp, '/version', CURRENT)).statusCode, 200);
    assert.equal((await get(prodApp, '/version', PREVIOUS)).statusCode, 200, 'secret cũ vẫn dùng được trong lúc đổi');
    assert.equal((await get(localApp, '/version')).statusCode, 200, 'local không có gateway nên không bắt buộc');
  } finally {
    await prodApp.close();
    await localApp.close();
    await pool.end();
  }
});
