import { createHash, generateKeyPairSync, sign as signPayload } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import type { Pool } from 'pg';
import type { FastifyRequest } from 'fastify';
import { buildApp } from '../src/runtime/app.ts';
import { readiness } from '../src/runtime/readiness.ts';
import { Identity, sessionCookies } from '../src/runtime/identity.ts';
import { buildAttestedAuthData, encodeCborAttestationObject } from '../src/runtime/webauthn.ts';
import { opsOperation } from '../src/runtime/ops.ts';
import { ApiError } from '../src/runtime/errors.ts';
import { contract, revision } from '../src/runtime/contracts.ts';
import { digest, hashPassword, seal, token, totp } from '../src/runtime/crypto.ts';
import type { Config } from '../src/runtime/config.ts';
import type { Tx } from '../src/runtime/uow.ts';

function prodConfig(): Config {
  return {
    profile: 'user',
    mode: 'production',
    databaseUrl: '',
    origin: 'https://finweave.pages.dev',
    pepper: Buffer.alloc(32, 7),
    replayKey: Buffer.alloc(32, 9),
    local: false,
    recoveryEpoch: 0,
  };
}

function createMemoryPool(users: Map<string, { identity: any; session: any }>) {
  const rates = new Map<string, { bucket: number; count: number }>();
  const sessions = new Map<string, any>();
  const challenges = new Map<string, any>();
  const replays = new Map<string, any>();
  for (const u of users.values()) if (u.session) sessions.set(u.session.id, u.session);
  const runSql = async (sql: string, values: unknown[] = []) => {
    if (/^(BEGIN|COMMIT|ROLLBACK|SET LOCAL|SELECT set_config)/.test(sql)) return { rows: [], rowCount: 0 };
    // FR-AUTH-10: chưa có lần đặt lại mật khẩu nào nên không có khóa 24 giờ.
    if (sql.includes("operation='security_lock'") && sql.startsWith('SELECT')) return { rows: [], rowCount: 0 };
    if (sql.includes('clock_timestamp')) return { rows: [{ now: Date.now() }], rowCount: 1 };
    if (sql.includes('fw_control.read_state')) return { rows: [{ epoch: 0, locked: false, maintenance: false }], rowCount: 1 };
    if (sql.includes('FROM fw_auth.sessions WHERE secret_digest=$1')) {
      const h = values[0] as string;
      const found = [...sessions.values()].find((s) => s.secret_digest === h);
      return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
    }
    if (sql.includes('FROM fw_auth.sessions WHERE id=$1')) {
      const id = values[0] as string;
      const found = sessions.get(id);
      return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
    }
    if (sql.startsWith('INSERT INTO fw_auth.sessions')) {
      const [id, subject_id, kind, secret_digest, csrf_digest, _pk, installation_id, epoch, recovery_epoch, expires_at, absolute_at] = values as any[];
      sessions.set(id, { id, subject_id, kind, secret_digest, csrf_digest, installation_id, epoch, recovery_epoch, revoked: false, expires_at, absolute_at, idle_at: expires_at });
      return { rows: [], rowCount: 1 };
    }
    if (sql.startsWith('INSERT INTO fw_auth.challenges')) {
      const [id, subject_id, purpose, nonce, code_digest, public_key, session_id, epoch, expires_at] = values as any[];
      challenges.set(id, { id, subject_id, purpose, nonce, code_digest, public_key, session_id, epoch, expires_at, attempts: 0, consumed: false });
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes('FROM fw_auth.challenges WHERE id=$1')) {
      const found = challenges.get(values[0] as string);
      return { rows: found ? [found] : [], rowCount: found ? 1 : 0 };
    }
    if (sql.startsWith('UPDATE fw_auth.challenges SET consumed=true')) {
      const found = challenges.get(values[0] as string);
      if (found) {
        found.consumed = true;
        found.attempts += 1;
      }
      return { rows: [], rowCount: found ? 1 : 0 };
    }
    if (sql.startsWith('INSERT INTO fw_auth.replays')) {
      if (sql.includes("'tag_rules'")) {
        const [scope, digestVal, body] = values as [string, string, string];
        replays.set(`${scope}|tag_rules|v1`, { scope, operation: 'tag_rules', key: 'v1', digest: digestVal, body });
      } else if (sql.includes("'webauthn_passkeys'")) {
        const [scope, key, digestVal, body] = values as [string, string, string, string];
        replays.set(`${scope}|webauthn_passkeys|${key}`, { scope, operation: 'webauthn_passkeys', key, digest: digestVal, body });
      }
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes('SELECT body FROM fw_auth.replays')) {
      const k = sql.includes("'tag_rules'")
        ? `${values[0]}|tag_rules|v1`
        : `${values[0]}|webauthn_passkeys|${values[1]}`;
      const found = replays.get(k);
      return { rows: found ? [{ body: found.body }] : [], rowCount: found ? 1 : 0 };
    }
    if (sql.includes('FROM fw_auth.identities WHERE id=$1')) {
      const id = values[0] as string;
      const found = users.get(id);
      return { rows: found ? [found.identity] : [], rowCount: found ? 1 : 0 };
    }
    if (sql.includes('FROM fw_auth.identities WHERE email=$1')) {
      const email = values[0] as string;
      const found = [...users.values()].find((u) => u.identity.email === email);
      return { rows: found ? [found.identity] : [], rowCount: found ? 1 : 0 };
    }
    if (sql.includes('INSERT INTO fw_auth.rates')) {
      const [key, bucket] = values as [string, number];
      const prev = rates.get(key);
      const count = prev && prev.bucket === bucket ? prev.count + 1 : 1;
      rates.set(key, { bucket, count });
      return { rows: [{ count }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  };
  return {
    async connect() {
      return {
        query: runSql,
        on() {},
        removeListener() {},
        release() {},
      };
    },
    query: runSql,
    async end() {},
  } as unknown as Pool;
}

test('sessionCookies explicitly enforces Secure, SameSite and Max-Age semantics', () => {
  // P0-04 (G-01): https dùng tiền tố __Host- và SameSite=Lax; local http giữ tên cũ.
  const httpsUser = sessionCookies('acc1', 'csrf1', false, true);
  assert.deepEqual(httpsUser, [
    '__Host-fw_session=acc1; HttpOnly; SameSite=Lax; Path=/; Secure',
    '__Host-fw_csrf=csrf1; SameSite=Lax; Path=/; Secure',
  ]);
  const httpLocal = sessionCookies('acc2', 'csrf2', false, false);
  assert.deepEqual(httpLocal, [
    'fw_test_session=acc2; HttpOnly; SameSite=Lax; Path=/',
    'fw_test_csrf=csrf2; SameSite=Lax; Path=/',
  ]);
  const adminClear = sessionCookies('', '', true, true);
  assert.deepEqual(adminClear, [
    '__Host-fw_admin_session=; HttpOnly; SameSite=Lax; Path=/; Secure; Max-Age=0',
    '__Host-fw_admin_csrf=; SameSite=Lax; Path=/; Secure; Max-Age=0',
  ]);
});

test('readiness refuses privileged or combined DB roles even in production mode', async () => {
  const cfg = prodConfig();
  for (const override of [{ rolsuper: true }, { rolbypassrls: true }, { combined: true }, { rolcreatedb: true }, { member: false }]) {
    const mockPool = {
      async query(sql: string) {
        if (sql.includes('FROM pg_roles')) {
          return {
            rows: [{
              rolsuper: false,
              rolbypassrls: false,
              rolcreaterole: false,
              rolcreatedb: false,
              rolreplication: false,
              member: true,
              combined: false,
              ...override,
            }],
          };
        }
        return { rows: [] };
      },
    } as unknown as Pool;
    await assert.rejects(() => readiness(mockPool, cfg), /PROCESS_DB_CAPABILITY_MISMATCH/);
  }
});

test('tag-rules, ai-chat and stale signOut cookie clearing enforce session, origin, CSRF and rate limits', async () => {
  const cfg = prodConfig();
  const future = new Date(Date.now() + 3600_000).toISOString();
  const idA = 'userA_' + token();
  const idB = 'userB_' + token();
  const accA = 'sessA_' + token();
  const csrfA = 'csrfA_' + token();
  const accB = 'sessB_' + token();
  const csrfB = 'csrfB_' + token();

  const users = new Map<string, { identity: any; session: any }>([
    [
      idA,
      {
        identity: { id: idA, email: 'a@example.com', name: 'User A', state: 'active', epoch: 0 },
        session: {
          id: 'sidA_' + token(),
          subject_id: idA,
          kind: 'web',
          secret_digest: digest(cfg.pepper, 'session', accA),
          csrf_digest: digest(cfg.pepper, 'csrf', csrfA),
          epoch: 0,
          recovery_epoch: 0,
          revoked: false,
          expires_at: future,
          absolute_at: future,
          idle_at: future,
        },
      },
    ],
    [
      idB,
      {
        identity: { id: idB, email: 'b@example.com', name: 'User B', state: 'active', epoch: 0 },
        session: {
          id: 'sidB_' + token(),
          subject_id: idB,
          kind: 'web',
          secret_digest: digest(cfg.pepper, 'session', accB),
          csrf_digest: digest(cfg.pepper, 'csrf', csrfB),
          epoch: 0,
          recovery_epoch: 0,
          revoked: false,
          expires_at: future,
          absolute_at: future,
          idle_at: future,
        },
      },
    ],
  ]);

  const pool = createMemoryPool(users);
  const app = await buildApp(cfg, pool, { async send() {} });
  const stateDir = process.env.FW_SECRET_FILE ? dirname(process.env.FW_SECRET_FILE) : tmpdir();
  const fileA = resolve(stateDir, `tag-rules-${idA}.json`);
  const fileB = resolve(stateDir, `tag-rules-${idB}.json`);

  try {
    // P0-04 (G-01): production chỉ nhận cookie __Host-; cookie tên cũ không đăng nhập được.
    assert.equal((await app.inject({ method: 'GET', url: '/v2/tag-rules', headers: { origin: cfg.origin, cookie: `fw_test_session=${accA}` } })).statusCode, 401);
    // 1. /v2/tag-rules unauthenticated -> 401; foreign Origin -> 403
    assert.equal((await app.inject({ method: 'GET', url: '/v2/tag-rules' })).statusCode, 401);
    assert.equal(
      (await app.inject({ method: 'GET', url: '/v2/tag-rules', headers: { origin: 'https://evil.pages.dev', cookie: `__Host-fw_session=${accA}` } })).statusCode,
      403,
    );

    // 2. PUT /v2/tag-rules enforces Origin + CSRF + isolates per identity
    assert.equal(
      (await app.inject({
        method: 'PUT',
        url: '/v2/tag-rules',
        headers: { origin: cfg.origin, cookie: `__Host-fw_session=${accA}` },
        payload: { rules: [{ pattern: 'coffee' }] },
      })).statusCode,
      403,
    );
    const putA = await app.inject({
      method: 'PUT',
      url: '/v2/tag-rules',
      headers: { origin: cfg.origin, cookie: `__Host-fw_session=${accA}`, 'x-fw-csrf': csrfA },
      payload: { rules: [{ pattern: 'coffee-a' }] },
    });
    assert.equal(putA.statusCode, 200);

    // 3. Same-origin GET without Origin header works for A, and B does not see A's rules
    const getA = await app.inject({
      method: 'GET',
      url: '/v2/tag-rules',
      headers: { cookie: `__Host-fw_session=${accA}` },
    });
    assert.equal(getA.statusCode, 200);
    assert.deepEqual(getA.json(), { rules: [{ pattern: 'coffee-a' }] });

    const getB = await app.inject({
      method: 'GET',
      url: '/v2/tag-rules',
      headers: { cookie: `__Host-fw_session=${accB}` },
    });
    assert.equal(getB.statusCode, 200);
    assert.deepEqual(getB.json(), { rules: null });

    // 4. POST /v2/ai/chat rejects unauthenticated, foreign origin, missing CSRF, and rate-limits after 10 calls
    assert.equal(
      (await app.inject({ method: 'POST', url: '/v2/ai/chat', headers: { origin: cfg.origin }, payload: { question: 'hi' } })).statusCode,
      401,
    );
    assert.equal(
      (await app.inject({
        method: 'POST',
        url: '/v2/ai/chat',
        headers: { origin: 'https://evil.pages.dev', cookie: `__Host-fw_session=${accA}`, 'x-fw-csrf': csrfA },
        payload: { question: 'hi' },
      })).statusCode,
      403,
    );
    assert.equal(
      (await app.inject({
        method: 'POST',
        url: '/v2/ai/chat',
        headers: { origin: cfg.origin, cookie: `__Host-fw_session=${accA}` },
        payload: { question: 'hi' },
      })).statusCode,
      403,
    );

    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      for (let i = 0; i < 10; i++) {
        const res = await app.inject({
          method: 'POST',
          url: '/v2/ai/chat',
          headers: { origin: cfg.origin, cookie: `__Host-fw_session=${accA}`, 'x-fw-csrf': csrfA },
          payload: { question: 'hi' },
        });
        assert.equal(res.statusCode, 200);
      }
      const rateLimited = await app.inject({
        method: 'POST',
        url: '/v2/ai/chat',
        headers: { origin: cfg.origin, cookie: `__Host-fw_session=${accA}`, 'x-fw-csrf': csrfA },
        payload: { question: 'hi' },
      });
      assert.equal(rateLimited.statusCode, 429);
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    }

    // 5. signOut with stale/unknown session returns 401 AND emits cookie-clearing Set-Cookie headers
    const signOutPath = Object.entries(contract.paths).find(([, v]: any) => v.post?.operationId === 'signOut')![0];
    const staleSignOut = await app.inject({
      method: 'POST',
      url: signOutPath,
      headers: {
        'content-type': 'application/json',
        'x-fw-contract-revision': revision,
        'x-fw-client': 'web',
        origin: cfg.origin,
        cookie: '__Host-fw_session=expired_or_revoked_tok',
        'x-fw-csrf': 'stale_csrf',
      },
      payload: {
        contractVersion: '2.0.0',
        requestId: token(),
        workspaceId: null,
        operationId: 'signOut',
        input: { sessionId: 'sid_missing' },
        mutation: { idempotencyKey: token(), expectedWorkspaceVersion: null, expectedObjectVersions: {}, previewToken: null },
      },
    });
    assert.equal(staleSignOut.statusCode, 401);
    const cleared = staleSignOut.headers['set-cookie'] as string[];
    assert(Array.isArray(cleared) && cleared.some((c) => c.startsWith('__Host-fw_session=;') && c.includes('Max-Age=0') && c.includes('Secure')));
  } finally {
    await app.close();
    await rm(fileA, { force: true }).catch(() => {});
    await rm(fileB, { force: true }).catch(() => {});
  }
});

test('resetIdentityPassword in production mode atomically revokes sessions, rejects replayed tokens and keeps identity active', async () => {
  const cfg = prodConfig();
  const oldPassword = 'OldOwnerPassword2026!';
  const newPassword = 'NewOwnerPassword2026!';
  const dummyHash = await hashPassword('DummyPasswordForTiming!');
  const idMgr = new Identity(cfg, dummyHash);
  const subjectId = 'subj_' + token();
  const identityRow: any = {
    id: subjectId,
    email: 'reset.owner@example.com',
    name: 'Reset Owner',
    password: await hashPassword(oldPassword),
    state: 'active',
    epoch: 0,
  };
  const validResetToken = 'tok_valid_' + token();
  const expiredResetToken = 'tok_exp_' + token();
  const resets = new Map<string, any>([
    [
      digest(cfg.pepper, 'reset', validResetToken),
      { digest: digest(cfg.pepper, 'reset', validResetToken), subject_id: subjectId, epoch: 0, consumed: false, expires_at: new Date(Date.now() + 600_000).toISOString() },
    ],
    [
      digest(cfg.pepper, 'reset', expiredResetToken),
      { digest: digest(cfg.pepper, 'reset', expiredResetToken), subject_id: subjectId, epoch: 0, consumed: false, expires_at: new Date(Date.now() - 10_000).toISOString() },
    ],
  ]);
  const replays = new Map<string, any>();
  const denies: any[] = [];
  const workspaces = [{ id: 'w1', subject_id: subjectId, blocked: false }];
  let sessionsRevoked = false;
  let devicesRevoked = false;
  let challengesConsumed = false;
  let recoveryConsumed = false;

  const tx = {
    async one(sql: string, values: unknown[] = []) {
      if (sql.includes('fw_control.read_state')) return { epoch: 0, locked: false, maintenance: false };
      if (sql.includes('FROM fw_auth.resets WHERE digest=$1')) return resets.get(values[0] as string);
      if (sql.includes('FROM fw_auth.identities WHERE id=$1')) return values[0] === subjectId ? identityRow : undefined;
      if (sql.includes('FROM fw_auth.identities WHERE email=$1')) return values[0] === identityRow.email ? identityRow : undefined;
      if (sql.includes('FROM fw_auth.replays WHERE')) return replays.get(`${values[0]}|${values[1]}|${values[2]}`);
      if (sql.includes('INSERT INTO fw_auth.rates')) return { count: 1 };
      return undefined;
    },
    async query(sql: string, values: unknown[] = []) {
      if (sql.startsWith('UPDATE fw_auth.identities SET password=$1,epoch=$2,state=$3')) {
        identityRow.password = values[0];
        identityRow.epoch = values[1];
        identityRow.state = values[2];
      } else if (sql.startsWith('UPDATE fw_auth.sessions SET revoked=true')) sessionsRevoked = true;
      else if (sql.startsWith('UPDATE fw_auth.devices SET revoked=true')) devicesRevoked = true;
      else if (sql.startsWith('UPDATE fw_auth.challenges SET consumed=true')) challengesConsumed = true;
      else if (sql.startsWith('UPDATE fw_auth.resets SET consumed=true')) {
        for (const row of resets.values()) if (row.subject_id === values[0]) row.consumed = true;
      } else if (sql.startsWith('UPDATE fw_auth.recovery_codes SET consumed=true')) recoveryConsumed = true;
      else if (sql.startsWith('UPDATE fw_finance.workspaces SET blocked=$2')) {
        for (const ws of workspaces) if (ws.subject_id === values[0]) ws.blocked = Boolean(values[1]);
      } else if (sql.startsWith('INSERT INTO fw_control.denies')) {
        denies.push({ id: values[0], subject_id: values[1], epoch: values[2], anchored: values[3] });
      } else if (sql.startsWith('INSERT INTO fw_auth.replays')) {
        replays.set(`${values[0]}|${values[1]}|${values[2]}`, { scope: values[0], operation: values[1], key: values[2], digest: values[3], body: values[4], expires_at: new Date(Date.now() + 300_000).toISOString() });
      }
      return { rows: [], rowCount: 1 };
    },
    async lock() {},
    async context() {},
    async now() { return Date.now(); },
  } as unknown as Tx;

  const mkResetReq = (resetToken: string, password: string) => ({
    contractVersion: '2.0.0' as const,
    requestId: token(),
    operationId: 'resetIdentityPassword',
    workspaceId: null,
    input: { resetToken, password, passwordConfirmation: password },
    mutation: { idempotencyKey: token(), expectedWorkspaceVersion: null, expectedObjectVersions: {}, previewToken: null },
  });

  // Unknown and expired reset tokens fail with 401 RESET_INVALID
  await assert.rejects(() => idMgr.reset(tx, mkResetReq('unknown_tok', newPassword)), (e: any) => e.status === 401 && e.code === 'RESET_INVALID');
  await assert.rejects(() => idMgr.reset(tx, mkResetReq(expiredResetToken, newPassword)), (e: any) => e.status === 401 && e.code === 'RESET_INVALID');

  // Valid production reset succeeds, revokes all old auth artifacts, anchors deny, and keeps identity active
  const resetReq = mkResetReq(validResetToken, newPassword);
  const res = await idMgr.reset(tx, resetReq);
  assert(!(res instanceof ApiError));
  assert.equal(res.data.synthetic, false);
  assert.equal(identityRow.state, 'active');
  assert.equal(identityRow.epoch, 1);
  assert.equal(workspaces[0].blocked, false);
  assert(sessionsRevoked && devicesRevoked && challengesConsumed && recoveryConsumed);
  assert.equal(denies.length, 1);
  assert.equal(denies[0].anchored, true);
  assert.equal(denies[0].epoch, 1);

  // Replaying same token with a fresh idempotencyKey is rejected with 401 RESET_INVALID
  await assert.rejects(() => idMgr.reset(tx, mkResetReq(validResetToken, newPassword)), (e: any) => e.status === 401 && e.code === 'RESET_INVALID');

  // Old password rejected, new password accepted for immediate signIn
  const http = { headers: { 'x-fw-client': 'web' } } as unknown as FastifyRequest;
  const oldSignIn = await idMgr.start(tx, {
    contractVersion: '2.0.0', requestId: token(), operationId: 'signIn', workspaceId: null,
    input: { email: identityRow.email, password: oldPassword, installationPublicKey: null },
    mutation: { idempotencyKey: token(), expectedWorkspaceVersion: null, expectedObjectVersions: {}, previewToken: null },
  }, http);
  assert(oldSignIn instanceof ApiError && oldSignIn.code === 'INVALID_CREDENTIALS');

  const newSignIn = await idMgr.start(tx, {
    contractVersion: '2.0.0', requestId: token(), operationId: 'signIn', workspaceId: null,
    input: { email: identityRow.email, password: newPassword, installationPublicKey: null },
    mutation: { idempotencyKey: token(), expectedWorkspaceVersion: null, expectedObjectVersions: {}, previewToken: null },
  }, http);
  assert(!(newSignIn instanceof ApiError) && Boolean(newSignIn.data.challengeId));
});


test('ops adminSignIn rejects legacy .local email and static TOTP seed in production mode', async () => {
  const factorKey = Buffer.alloc(32, 5);
  const cfg: Config = {
    ...prodConfig(),
    profile: 'ops',
    opsBusinessDatabaseUrl: 'postgresql://unused',
    factorKey,
  };
  const adminPass = 'AdminStrongPassword!2026';
  const adminHash = await hashPassword(adminPass);
  const staticSeed = Buffer.alloc(20, 7);
  const randomSeed = Buffer.alloc(32, 11);
  const staticId = 'ops_static_' + token();
  const randomId = 'ops_random_' + token();
  const opsUsers = new Map<string, any>([
    [
      'legacy-static@realcorp.example',
      { id: staticId, email: 'legacy-static@realcorp.example', password: adminHash, seed: seal(factorKey, staticSeed.toString('base64url'), 'totp:' + staticId), active: true, epoch: 0, last_step: 0 },
    ],
    [
      'ops-rotated@realcorp.example',
      { id: randomId, email: 'ops-rotated@realcorp.example', password: adminHash, seed: seal(factorKey, randomSeed.toString('base64url'), 'totp:' + randomId), active: true, epoch: 0, last_step: 0 },
    ],
  ]);

  const tx = {
    async one(sql: string, values: unknown[] = []) {
      if (sql.includes('fw_control.read_state')) return { epoch: 0, locked: false, maintenance: false };
      if (sql.includes('INSERT INTO fw_ops.rates')) return { count: 1 };
      if (sql.includes('FROM fw_ops.identities WHERE email=$1')) return opsUsers.get(values[0] as string);
      if (sql.includes('FROM fw_ops.replays')) return undefined;
      return undefined;
    },
    async query() {
      return { rows: [], rowCount: 0 };
    },
    async lock() {},
    async context() {},
    async now() {
      return Date.now();
    },
  } as unknown as Tx;

  const reqBase = (email: string, mfaCode: string) => ({
    contractVersion: '2.0.0' as const,
    requestId: token(),
    operationId: 'adminSignIn',
    workspaceId: null,
    input: { email, password: adminPass, mfaCode },
    mutation: { idempotencyKey: token(), expectedWorkspaceVersion: null, expectedObjectVersions: {}, previewToken: null },
  });
  const http = { ip: '127.0.0.1', headers: { origin: cfg.origin } } as unknown as FastifyRequest;
  const currentStep = Math.floor(Date.now() / 30000);

  // Legacy .local address blocked in production
  await assert.rejects(
    () => opsOperation(tx, cfg, reqBase('admin@finweave.local', totp(staticSeed, currentStep)), http, adminHash),
    (e: any) => e.status === 400 && e.code === 'BAD_REQUEST',
  );

  // Legacy static 20-byte 0x07 seed rejected even if password + computed TOTP code match
  const staticRes = await opsOperation(tx, cfg, reqBase('legacy-static@realcorp.example', totp(staticSeed, currentStep)), http, adminHash);
  assert(staticRes instanceof ApiError && staticRes.status === 401 && staticRes.code === 'INVALID_CREDENTIALS');

  // Fresh rotated 32-byte random seed accepted
  const okRes = await opsOperation(tx, cfg, reqBase('ops-rotated@realcorp.example', totp(randomSeed, currentStep)), http, adminHash);
  assert(!(okRes instanceof ApiError) && okRes.data.role === 'admin');
});

test('WebAuthn Passkey blocks AiTM phishing origin/rpIdHash relay and cloned signCount while issuing session on valid assertion', async () => {
  const cfg = prodConfig();
  const future = new Date(Date.now() + 3600_000).toISOString();
  const idA = 'userWA_' + token();
  const accA = 'sessWA_' + token();
  const csrfA = 'csrfWA_' + token();
  const emailA = 'passkey@example.com';

  const users = new Map<string, { identity: any; session: any }>([
    [
      idA,
      {
        identity: { id: idA, email: emailA, name: 'Passkey User', state: 'active', epoch: 0 },
        session: {
          id: 'sidWA_' + token(),
          subject_id: idA,
          kind: 'web',
          secret_digest: digest(cfg.pepper, 'session', accA),
          csrf_digest: digest(cfg.pepper, 'csrf', csrfA),
          epoch: 0,
          recovery_epoch: 0,
          revoked: false,
          expires_at: future,
          absolute_at: future,
          idle_at: future,
        },
      },
    ],
  ]);

  const pool = createMemoryPool(users);
  const app = await buildApp(cfg, pool, { async send() {} });
  const stateDir = process.env.FW_SECRET_FILE ? dirname(process.env.FW_SECRET_FILE) : tmpdir();
  const passkeyFile = resolve(stateDir, `passkeys-user-${idA}.json`);

  const { publicKey: ecPub, privateKey: ecPriv } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const publicKeySpki = (ecPub.export({ format: 'der', type: 'spki' }) as Buffer).toString('base64url');
  const credentialId = 'cred_' + token();

  const makeAuthData = (rpId: string, signCount: number, flags = 0x05) => {
    const rpHash = createHash('sha256').update(rpId).digest();
    const tail = Buffer.alloc(5);
    tail[0] = flags; // 0x05 = UP | UV, 0x01 = UP without UV
    tail.writeUInt32BE(signCount, 1);
    return Buffer.concat([rpHash, tail]);
  };
  const signAssertion = (challenge: string, clientOrigin: string, rpId: string, signCount: number, flags = 0x05) => {
    const clientDataBuf = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge, origin: clientOrigin }), 'utf8');
    const authData = makeAuthData(rpId, signCount, flags);
    const clientHash = createHash('sha256').update(clientDataBuf).digest();
    const sig = signPayload('sha256', Buffer.concat([authData, clientHash]), ecPriv);
    return {
      credentialId,
      clientDataJSON: clientDataBuf.toString('base64url'),
      authenticatorData: authData.toString('base64url'),
      signature: sig.toString('base64url'),
    };
  };

  try {
    const rpId = new URL(cfg.origin).hostname;
    const { publicKey: roguePub } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const rogueSpki = (roguePub.export({ format: 'der', type: 'spki' }) as Buffer).toString('base64url');
    const attestedAuthData = buildAttestedAuthData(rpId, 0, credentialId, publicKeySpki, 0x45);
    const attestationObject = encodeCborAttestationObject(attestedAuthData).toString('base64url');

    // 1a. Registration rejects spoofed publicKeySpki differing from COSE key inside attestationObject -> 403
    const badRegOpts = (await app.inject({
      method: 'POST',
      url: '/v2/webauthn/register/options',
      headers: { origin: cfg.origin, cookie: `__Host-fw_session=${accA}`, 'x-fw-csrf': csrfA },
    })).json();
    assert.equal(badRegOpts.authenticatorSelection.userVerification, 'required');
    const spoofedKeyRes = await app.inject({
      method: 'POST',
      url: '/v2/webauthn/register/verify',
      headers: { origin: cfg.origin, cookie: `__Host-fw_session=${accA}`, 'x-fw-csrf': csrfA },
      payload: {
        challengeId: badRegOpts.challengeId,
        credentialId,
        clientDataJSON: Buffer.from(JSON.stringify({ type: 'webauthn.create', challenge: badRegOpts.challenge, origin: cfg.origin })).toString('base64url'),
        attestationObject,
        publicKeySpki: rogueSpki,
      },
    });
    assert.equal(spoofedKeyRes.statusCode, 403);

    // 1b. Registration rejects missing User Verification bit (flags=0x41 -> AT|UP without UV) -> 403
    const noUvRegOpts = (await app.inject({
      method: 'POST',
      url: '/v2/webauthn/register/options',
      headers: { origin: cfg.origin, cookie: `__Host-fw_session=${accA}`, 'x-fw-csrf': csrfA },
    })).json();
    const noUvAuthData = buildAttestedAuthData(rpId, 0, credentialId, publicKeySpki, 0x41);
    const noUvRegRes = await app.inject({
      method: 'POST',
      url: '/v2/webauthn/register/verify',
      headers: { origin: cfg.origin, cookie: `__Host-fw_session=${accA}`, 'x-fw-csrf': csrfA },
      payload: {
        challengeId: noUvRegOpts.challengeId,
        credentialId,
        clientDataJSON: Buffer.from(JSON.stringify({ type: 'webauthn.create', challenge: noUvRegOpts.challenge, origin: cfg.origin })).toString('base64url'),
        attestationObject: encodeCborAttestationObject(noUvAuthData).toString('base64url'),
      },
    });
    assert.equal(noUvRegRes.statusCode, 403);

    // 1c. Valid registration extracts P-256 key directly from attestationObject CBOR (even without client publicKeySpki)
    const regOptsRes = await app.inject({
      method: 'POST',
      url: '/v2/webauthn/register/options',
      headers: { origin: cfg.origin, cookie: `__Host-fw_session=${accA}`, 'x-fw-csrf': csrfA },
    });
    assert.equal(regOptsRes.statusCode, 200);
    const regOpts = regOptsRes.json();

    const regVerifyRes = await app.inject({
      method: 'POST',
      url: '/v2/webauthn/register/verify',
      headers: { origin: cfg.origin, cookie: `__Host-fw_session=${accA}`, 'x-fw-csrf': csrfA },
      payload: {
        challengeId: regOpts.challengeId,
        credentialId,
        clientDataJSON: Buffer.from(JSON.stringify({ type: 'webauthn.create', challenge: regOpts.challenge, origin: cfg.origin })).toString('base64url'),
        attestationObject,
        label: 'Security Key',
      },
    });
    assert.equal(regVerifyRes.statusCode, 200, regVerifyRes.body);
    assert.equal(regVerifyRes.json().registered, true);

    // 2. Anti-enumeration: unenrolled/unknown email still returns 200 options, while verify rejects with 401
    const missingOpts = await app.inject({
      method: 'POST',
      url: '/v2/webauthn/authenticate/options',
      headers: { origin: cfg.origin },
      payload: { email: 'nobody@example.com' },
    });
    assert.equal(missingOpts.statusCode, 200);
    const missingBody = missingOpts.json();
    assert.equal(missingBody.userVerification, 'required');
    assert.equal(missingBody.allowCredentials.length, 1);
    const syntheticVerify = await app.inject({
      method: 'POST',
      url: '/v2/webauthn/authenticate/verify',
      headers: { origin: cfg.origin },
      payload: {
        challengeId: missingBody.challengeId,
        ...signAssertion(missingBody.challenge, cfg.origin, rpId, 1),
      },
    });
    assert.equal(syntheticVerify.statusCode, 401);

    // 3. Assertion without UV bit (flags=0x01) -> 403
    const noUvOpts = (await app.inject({
      method: 'POST',
      url: '/v2/webauthn/authenticate/options',
      headers: { origin: cfg.origin },
      payload: { email: emailA },
    })).json();
    const noUvVerify = await app.inject({
      method: 'POST',
      url: '/v2/webauthn/authenticate/verify',
      headers: { origin: cfg.origin },
      payload: {
        challengeId: noUvOpts.challengeId,
        ...signAssertion(noUvOpts.challenge, cfg.origin, rpId, 1, 0x01),
      },
    });
    assert.equal(noUvVerify.statusCode, 403);

    // 4. AiTM Phishing Relay attempt (origin inside signed clientDataJSON != finweave.pages.dev) -> 403
    const phishOpts = (await app.inject({
      method: 'POST',
      url: '/v2/webauthn/authenticate/options',
      headers: { origin: cfg.origin },
      payload: { email: emailA },
    })).json();
    const phishVerify = await app.inject({
      method: 'POST',
      url: '/v2/webauthn/authenticate/verify',
      headers: { origin: cfg.origin },
      payload: {
        challengeId: phishOpts.challengeId,
        ...signAssertion(phishOpts.challenge, 'https://finweave-login.evil', rpId, 1),
      },
    });
    assert.equal(phishVerify.statusCode, 403);

    // 5. Forged rpIdHash in authenticatorData -> 403
    const rpOpts = (await app.inject({
      method: 'POST',
      url: '/v2/webauthn/authenticate/options',
      headers: { origin: cfg.origin },
      payload: { email: emailA },
    })).json();
    const rpVerify = await app.inject({
      method: 'POST',
      url: '/v2/webauthn/authenticate/verify',
      headers: { origin: cfg.origin },
      payload: {
        challengeId: rpOpts.challengeId,
        ...signAssertion(rpOpts.challenge, cfg.origin, 'finweave-login.evil', 1),
      },
    });
    assert.equal(rpVerify.statusCode, 403);

    // 6. Valid origin-bound assertion issues real Secure HttpOnly session cookies (signCount = 1)
    const okOpts = (await app.inject({
      method: 'POST',
      url: '/v2/webauthn/authenticate/options',
      headers: { origin: cfg.origin },
      payload: { email: emailA },
    })).json();
    const okVerify = await app.inject({
      method: 'POST',
      url: '/v2/webauthn/authenticate/verify',
      headers: { origin: cfg.origin },
      payload: {
        challengeId: okOpts.challengeId,
        ...signAssertion(okOpts.challenge, cfg.origin, rpId, 1),
      },
    });
    assert.equal(okVerify.statusCode, 200);
    const setCookies = okVerify.headers['set-cookie'];
    assert(Array.isArray(setCookies) && setCookies.some((c) => c.includes('__Host-fw_session=') && c.includes('HttpOnly') && c.includes('Secure')));
    const newSessionPair = setCookies.find((c) => c.startsWith('__Host-fw_session='))!.split(';')[0]!;
    const tagCheck = await app.inject({ method: 'GET', url: '/v2/tag-rules', headers: { origin: cfg.origin, cookie: newSessionPair } });
    assert.equal(tagCheck.statusCode, 200);

    // 7. Cloned authenticator with non-increasing signCount (1 <= 1) rejected -> 401
    const cloneOpts = (await app.inject({
      method: 'POST',
      url: '/v2/webauthn/authenticate/options',
      headers: { origin: cfg.origin },
      payload: { email: emailA },
    })).json();
    const cloneVerify = await app.inject({
      method: 'POST',
      url: '/v2/webauthn/authenticate/verify',
      headers: { origin: cfg.origin },
      payload: {
        challengeId: cloneOpts.challengeId,
        ...signAssertion(cloneOpts.challenge, cfg.origin, rpId, 1),
      },
    });
    assert.equal(cloneVerify.statusCode, 401);
  } finally {
    await app.close();
    await rm(passkeyFile, { force: true });
  }
});
