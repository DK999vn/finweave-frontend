// P0-05 (G-T-01, test-strategy §5 mục 1): cookie cũ sau khi đăng xuất phải nhận 401, kể cả khi đăng xuất
// hai lần, với cả đường API trong hợp đồng lẫn route ngoài hợp đồng, và cả với phiên Admin.
// Chạy trên PostgreSQL thật: Windows dùng embedded PostgreSQL, CI Linux đặt FINWEAVE_PG_INTEGRATION=1.
// Tên cookie lấy từ Set-Cookie (không viết cứng), nên test giữ nguyên khi đổi tên cookie (P0-04).
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { Pool } from 'pg';
import type { LightMyRequestResponse } from 'fastify';
import { buildApp } from '../src/runtime/app.ts';
import type { Config } from '../src/runtime/config.ts';
import { contract, revision, validator } from '../src/runtime/contracts.ts';
import { hashPassword, seal, token, totp } from '../src/runtime/crypto.ts';
import { startCluster } from '../scripts/runtime-cluster.ts';

const canRunCluster = process.platform === 'win32' || process.env.FINWEAVE_PG_INTEGRATION === '1';
const path = (op: string) => Object.entries(contract.paths).find(([, v]: any) => v.post?.operationId === op)![0];
const envelope = (op: string, input: unknown = {}): any => ({
  contractVersion: '2.0.0', requestId: token(), workspaceId: null, operationId: op, input,
  mutation: contract.components.schemas[op + 'Request'].properties.mutation.type === 'null' ? null
    : { idempotencyKey: token(), expectedWorkspaceVersion: null, expectedObjectVersions: {}, previewToken: null },
});
type Jar = { cookie: string; csrf: string };
const setCookies = (res: LightMyRequestResponse) => ([] as string[]).concat((res.headers['set-cookie'] as string[] | string | undefined) ?? []);
function jar(res: LightMyRequestResponse): Jar {
  const pairs = setCookies(res).map(c => c.split(';')[0]!);
  const csrf = pairs.find(p => /csrf=/.test(p.split('=')[0] + '='))!;
  assert.ok(csrf && pairs.length >= 2, 'phản hồi đăng nhập phải đặt cookie phiên và CSRF');
  return { cookie: pairs.join('; '), csrf: csrf.slice(csrf.indexOf('=') + 1) };
}
const clearsCookies = (res: LightMyRequestResponse) => {
  const set = setCookies(res);
  return set.length >= 2 && set.every(c => /^[^=]+=;/.test(c) && /Max-Age=0/.test(c));
};

function client(app: Awaited<ReturnType<typeof buildApp>>, config: Config, web: boolean) {
  return async (op: string, input: unknown = {}, session: Jar | null = null): Promise<{ res: LightMyRequestResponse; body: any }> => {
    const res = await app.inject({
      method: 'POST', url: path(op), payload: envelope(op, input),
      headers: {
        'x-fw-contract-revision': revision, 'content-type': 'application/json', origin: config.origin,
        ...(web ? { 'x-fw-client': 'web' } : {}), ...(session ? { cookie: session.cookie, 'x-fw-csrf': session.csrf } : {}),
      },
    });
    const body: any = res.json();
    assert.ok(validator(res.statusCode === 200 ? op + 'Reply' : 'Error')(body), `${op}: ${JSON.stringify(body)}`);
    return { res, body };
  };
}

test('người dùng: cookie cũ bị 401 ở mọi đường sau khi đăng xuất; đăng xuất lần hai cũng 401; phiên khác không bị ảnh hưởng', { skip: !canRunCluster }, async () => {
  const cluster = await startCluster('logout-user-' + Date.now());
  const config = cluster.configs.user;
  const pool = new Pool({ connectionString: config.databaseUrl, max: 4 });
  // pool.end() trả về trước khi socket đóng hẳn; `pg_ctl stop -m fast` có thể cắt kết nối nhàn rỗi và pg phát
  // 'error' không ai nghe → uncaughtException lúc dọn dẹp (không phải lỗi test).
  for (const p of [pool, cluster.admin]) p.on('error', () => {});
  const mails: any[] = [];
  const app = await buildApp(config, pool, { async send(m) { mails.push(m); } });
  const call = client(app, config, true);
  const tagRules = (s: Jar) => app.inject({ method: 'GET', url: '/v2/tag-rules', headers: { origin: config.origin, cookie: s.cookie } });
  try {
    const email = 'logout@owner.test', password = 'Synthetic password 2026!';
    const start = await call('registerIdentity', { email, name: 'logout', password, passwordConfirmation: password, syntheticAcknowledgement: true, installationPublicKey: null });
    assert.equal(start.res.statusCode, 200, JSON.stringify(start.body));
    const verified = await call('verifyIdentityChallenge', { challengeId: start.body.data.challengeId, code: mails.at(-1).code });
    assert.equal(verified.res.statusCode, 200, JSON.stringify(verified.body));
    const first = jar(verified.res), firstId = verified.body.data.session.sessionId as string;

    // Phiên thứ hai của cùng người dùng (thiết bị khác).
    const signIn = await call('signIn', { email, password, installationPublicKey: null });
    assert.equal(signIn.res.statusCode, 200, JSON.stringify(signIn.body));
    const secondVerified = signIn.body.data.challengeId
      ? await call('verifyIdentityChallenge', { challengeId: signIn.body.data.challengeId, code: mails.at(-1).code })
      : signIn;
    assert.equal(secondVerified.res.statusCode, 200, JSON.stringify(secondVerified.body));
    const second = jar(secondVerified.res), secondId = secondVerified.body.data.session.sessionId as string;
    assert.notEqual(firstId, secondId);

    assert.equal((await call('getSession', {}, first)).res.statusCode, 200);
    assert.equal((await tagRules(first)).statusCode, 200);

    const out = await call('signOut', { sessionId: firstId }, first);
    assert.equal(out.res.statusCode, 200);
    assert.ok(clearsCookies(out.res), `đăng xuất phải xóa cookie: ${setCookies(out.res).join(' | ')}`);

    // Cookie cũ (gửi lại nguyên văn, như trình duyệt bị đánh cắp cookie) không còn dùng được.
    assert.equal((await call('getSession', {}, first)).res.statusCode, 401);
    assert.equal((await call('listSessions', { page: { cursor: null, pageSize: 10 } }, first)).res.statusCode, 401);
    assert.equal((await call('renewSession', {}, first)).res.statusCode, 401);
    assert.equal((await tagRules(first)).statusCode, 401, 'route ngoài hợp đồng cũng phải từ chối');

    // Đăng xuất lần hai bằng cookie cũ: 401, vẫn trả lệnh xóa cookie, không hồi sinh phiên.
    const again = await call('signOut', { sessionId: firstId }, first);
    assert.equal(again.res.statusCode, 401);
    assert.equal((await call('getSession', {}, first)).res.statusCode, 401);

    // Chỉ phiên đã đăng xuất bị thu hồi; phiên kia vẫn chạy, và cũng 401 sau khi tự đăng xuất.
    assert.equal((await call('getSession', {}, second)).res.statusCode, 200);
    assert.equal((await call('signOut', { sessionId: secondId }, second)).res.statusCode, 200);
    assert.equal((await call('getSession', {}, second)).res.statusCode, 401);
    assert.equal((await tagRules(second)).statusCode, 401);

    const rows = await cluster.admin.query('SELECT id, revoked FROM fw_auth.sessions WHERE id = ANY($1) ORDER BY id', [[firstId, secondId]]);
    assert.deepEqual(rows.rows.map(r => r.revoked), [true, true]);
  } finally {
    await app.close();
    await pool.end();
    await cluster.stop();
  }
});

test('Admin: cookie phiên Admin cũ bị 401 sau adminSignOut; đăng xuất lần hai cũng 401', { skip: !canRunCluster }, async () => {
  const cluster = await startCluster('logout-admin-' + Date.now());
  const config = cluster.configs.ops;
  const pool = new Pool({ connectionString: config.databaseUrl, max: 3 });
  // pool.end() trả về trước khi socket đóng hẳn; `pg_ctl stop -m fast` có thể cắt kết nối nhàn rỗi và pg phát
  // 'error' không ai nghe → uncaughtException lúc dọn dẹp (không phải lỗi test).
  for (const p of [pool, cluster.admin]) p.on('error', () => {});
  const app = await buildApp(config, pool, { async send() { throw Error('OPS_MAIL_FORBIDDEN'); } });
  const call = client(app, config, false);
  try {
    const id = token(), seed = randomBytes(20), password = 'Synthetic Ops password 2026!';
    await cluster.admin.query('INSERT INTO fw_ops.identities(id,email,password,seed) VALUES($1,$2,$3,$4)',
      [id, 'logout@ops.test', await hashPassword(password), seal(config.factorKey!, seed.toString('base64url'), 'totp:' + id)]);
    const signIn = await call('adminSignIn', { email: 'logout@ops.test', password, mfaCode: totp(seed, Math.floor(Date.now() / 30000)) });
    assert.equal(signIn.res.statusCode, 200, JSON.stringify(signIn.body));
    const admin = jar(signIn.res);
    assert.equal((await call('opsStatus', {}, admin)).res.statusCode, 200);

    const out = await call('adminSignOut', {}, admin);
    assert.equal(out.res.statusCode, 200);
    assert.ok(clearsCookies(out.res), `adminSignOut phải xóa cookie: ${setCookies(out.res).join(' | ')}`);

    assert.equal((await call('opsStatus', {}, admin)).res.statusCode, 401);
    assert.equal((await call('adminSignOut', {}, admin)).res.statusCode, 401);
    assert.equal((await call('opsStatus', {}, admin)).res.statusCode, 401);

    const row = await cluster.admin.query('SELECT bool_and(revoked) AS all_revoked, count(*)::int AS n FROM fw_ops.sessions WHERE subject_id = $1', [id]);
    assert.deepEqual(row.rows[0], { all_revoked: true, n: 1 });
  } finally {
    await app.close();
    await pool.end();
    await cluster.stop();
  }
});
