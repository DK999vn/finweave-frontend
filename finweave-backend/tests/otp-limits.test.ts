// P0-06 (G-06, FR-AUTH-02, tiêu chí chấp nhận của 02-auth.md): mã hạn 10 phút, 5 lần thử, gửi lại sau 60 giây,
// tối đa 3 mã mỗi 10 phút cho một email, mã mới làm mã cũ mất hiệu lực, không dùng chéo mục đích.
// PostgreSQL thật: Windows dùng embedded PostgreSQL, CI Linux đặt FINWEAVE_PG_INTEGRATION=1.
// Hợp đồng r5 chưa có OTP_INVALID/OTP_LOCKED (đến r6, P2-05), nên cả hai đều là CHALLENGE_INVALID.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
import type { LightMyRequestResponse } from 'fastify';
import { buildApp } from '../src/runtime/app.ts';
import { contract, revision, validator } from '../src/runtime/contracts.ts';
import { token } from '../src/runtime/crypto.ts';
import { EMAIL_OTP_TTL_MS, OTP_MAX_ATTEMPTS, OTP_SEND_WINDOW_S } from '../src/runtime/identity.ts';
import { startCluster } from '../scripts/runtime-cluster.ts';

const canRunCluster = process.platform === 'win32' || process.env.FINWEAVE_PG_INTEGRATION === '1';
const path = (op: string) => Object.entries(contract.paths).find(([, v]: any) => v.post?.operationId === op)![0];
const envelope = (op: string, input: unknown = {}): any => ({
  contractVersion: '2.0.0', requestId: token(), workspaceId: null, operationId: op, input,
  mutation: contract.components.schemas[op + 'Request'].properties.mutation.type === 'null' ? null
    : { idempotencyKey: token(), expectedWorkspaceVersion: null, expectedObjectVersions: {}, previewToken: null },
});
const wrong = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');

async function harness(label: string) {
  // Bộ đếm "3 mã mỗi 10 phút" theo cửa sổ cố định: tránh chạy sát ranh giới cửa sổ để test không chập chờn.
  const left = OTP_SEND_WINDOW_S - Math.floor(Date.now() / 1000) % OTP_SEND_WINDOW_S;
  if (left < 30) await new Promise(r => setTimeout(r, (left + 1) * 1000));
  const cluster = await startCluster(label + '-' + Date.now());
  const config = cluster.configs.user;
  const pool = new Pool({ connectionString: config.databaseUrl, max: 8 });
  // Lúc dừng cluster, pool.end() trả về trước khi socket đóng hẳn; `pg_ctl stop -m fast` có thể cắt kết nối
  // nhàn rỗi đó và pg phát 'error' không ai nghe → uncaughtException. Lỗi lúc dọn dẹp, không phải lỗi test.
  for (const p of [pool, cluster.admin]) p.on('error', () => {});
  const mails: any[] = [];
  const app = await buildApp(config, pool, { async send(m) { mails.push(m); } });
  const call = async (op: string, input: unknown = {}, cookie?: { cookie: string; csrf: string }): Promise<{ res: LightMyRequestResponse; body: any }> => {
    const res = await app.inject({
      method: 'POST', url: path(op), payload: envelope(op, input),
      headers: { 'x-fw-contract-revision': revision, 'content-type': 'application/json', 'x-fw-client': 'web', origin: config.origin, ...(cookie ? { cookie: cookie.cookie, 'x-fw-csrf': cookie.csrf } : {}) },
    });
    const body: any = res.json();
    assert.ok(validator(res.statusCode === 200 ? op + 'Reply' : 'Error')(body), `${op}: ${JSON.stringify(body)}`);
    return { res, body };
  };
  const password = 'Synthetic password 2026!';
  // Giả lập thời gian trôi: lùi mọi challenge của người dùng `seconds` giây (đồng hồ là clock_timestamp() của DB).
  const age = (email: string, seconds: number) => cluster.admin.query(
    `UPDATE fw_auth.challenges SET expires_at = expires_at - make_interval(secs => $2) WHERE subject_id = (SELECT id FROM fw_auth.identities WHERE email = $1)`, [email, seconds]);
  const register = async (email: string) => {
    const start = await call('registerIdentity', { email, name: email.split('@')[0], password, passwordConfirmation: password, syntheticAcknowledgement: true, installationPublicKey: null });
    assert.equal(start.res.statusCode, 200, JSON.stringify(start.body));
    return { challengeId: start.body.data.challengeId as string, code: mails.at(-1).code as string, expiresAt: start.body.data.expiresAt as string };
  };
  const verify = (challengeId: string, code: string) => call('verifyIdentityChallenge', { challengeId, code });
  const signIn = async (email: string) => {
    const r = await call('signIn', { email, password, installationPublicKey: null });
    return r.res.statusCode === 200 ? { status: 200, challengeId: r.body.data.challengeId as string, code: mails.at(-1).code as string } : { status: r.res.statusCode, code: r.body.code as string };
  };
  const stop = async () => { await app.close(); await pool.end(); await cluster.stop(); };
  return { cluster, call, register, verify, signIn, age, stop, mails };
}

test('mã hạn 10 phút; 5 lần sai thì mã bị khóa, kể cả lần thứ 6 dùng mã đúng', { skip: !canRunCluster }, async () => {
  const h = await harness('otp-brute');
  try {
    const before = Date.now();
    const r = await h.register('brute@owner.test');
    const ttl = Date.parse(r.expiresAt) - before;
    assert.ok(ttl > EMAIL_OTP_TTL_MS - 5000 && ttl <= EMAIL_OTP_TTL_MS + 5000, `hạn mã ≈ 10 phút, thực tế ${ttl} ms`);
    assert.equal(EMAIL_OTP_TTL_MS, 600_000);
    for (let n = 0; n < OTP_MAX_ATTEMPTS; n++) {
      const bad = await h.verify(r.challengeId, wrong(r.code));
      assert.equal(bad.res.statusCode, 401);
      assert.equal(bad.body.code, 'CHALLENGE_INVALID');
    }
    const sixth = await h.verify(r.challengeId, r.code);
    assert.equal(sixth.res.statusCode, 401, 'lần thứ 6, dù mã đúng, vẫn bị từ chối');
    assert.equal(sixth.body.code, 'CHALLENGE_INVALID');
  } finally { await h.stop(); }
});

test('20 lần nhập sai song song chỉ được tính đúng 5 lần thử, sau đó mã đúng cũng bị khóa', { skip: !canRunCluster }, async () => {
  const h = await harness('otp-parallel');
  try {
    const r = await h.register('parallel@owner.test');
    const results = await Promise.all(Array.from({ length: 20 }, () => h.verify(r.challengeId, wrong(r.code))));
    assert.deepEqual(results.map(x => x.res.statusCode), Array(20).fill(401));
    const row = await h.cluster.admin.query('SELECT attempts FROM fw_auth.challenges WHERE id = $1', [r.challengeId]);
    assert.equal(row.rows[0].attempts, OTP_MAX_ATTEMPTS);
    assert.equal((await h.verify(r.challengeId, r.code)).res.statusCode, 401);
  } finally { await h.stop(); }
});

test('mã gắn với challenge và mục đích: không dùng chéo', { skip: !canRunCluster }, async () => {
  const h = await harness('otp-purpose');
  try {
    const email = 'purpose@owner.test';
    const reg = await h.register(email);
    const ok = await h.verify(reg.challengeId, reg.code);
    assert.equal(ok.res.statusCode, 200);
    const pairs = ([] as string[]).concat(ok.res.headers['set-cookie'] as string[]).map(c => c.split(';')[0]!);
    const session = { cookie: pairs.join('; '), csrf: pairs.find(p => /csrf=/.test(p.split('=')[0] + '='))!.split('=').slice(1).join('=') };

    // Mã xác thực lại (mục đích reauth) không dùng được để đăng nhập.
    const reauth = await h.call('requestOwnerReauthentication', { password: 'Synthetic password 2026!' }, session);
    assert.equal(reauth.res.statusCode, 200, JSON.stringify(reauth.body));
    const reauthCode = h.mails.at(-1).code as string;
    const cross = await h.verify(reauth.body.data.challengeId, reauthCode);
    assert.equal(cross.res.statusCode, 401);
    assert.equal(cross.body.code, 'CHALLENGE_INVALID');

    // Mã đăng nhập đúng nhưng ghép với challenge khác thì bị từ chối.
    const login = await h.signIn(email);
    assert.equal(login.status, 200);
    assert.equal((await h.verify(reauth.body.data.challengeId, login.code!)).res.statusCode, 401);
    assert.equal((await h.verify(reg.challengeId, login.code!)).res.statusCode, 401, 'challenge đã dùng không dùng lại được');
    assert.equal((await h.verify(login.challengeId!, login.code!)).res.statusCode, 200);
  } finally { await h.stop(); }
});

test('gửi lại sau 60 giây; mã mới làm mã cũ mất hiệu lực; tối đa 3 mã mỗi 10 phút', { skip: !canRunCluster }, async () => {
  const h = await harness('otp-resend');
  try {
    const email = 'resend@owner.test';
    const reg = await h.register(email); // mã thứ 1 trong cửa sổ 10 phút
    assert.equal((await h.verify(reg.challengeId, reg.code)).res.statusCode, 200);

    const first = await h.signIn(email); // mã thứ 2
    assert.equal(first.status, 200);
    const tooSoon = await h.signIn(email);
    assert.deepEqual(tooSoon, { status: 429, code: 'RATE_LIMITED' }, 'chưa đủ 60 giây thì không gửi mã mới');

    await h.age(email, 61);
    const second = await h.signIn(email); // mã thứ 3
    assert.equal(second.status, 200);
    assert.notEqual(second.challengeId, first.challengeId);
    assert.equal((await h.verify(first.challengeId!, first.code!)).res.statusCode, 401, 'mã cũ mất hiệu lực khi có mã mới');

    await h.age(email, 61);
    const fourth = await h.signIn(email);
    assert.deepEqual(fourth, { status: 429, code: 'RATE_LIMITED' }, 'mã thứ 4 trong 10 phút bị chặn');
    assert.equal((await h.verify(second.challengeId!, second.code!)).res.statusCode, 200, 'mã còn hiệu lực vẫn dùng được');
  } finally { await h.stop(); }
});
