// P0-11 (G-17): Android đã bỏ ở SRS v4. Ở production, đăng nhập native (Bearer + x-fw-native-proof) và
// collector (x-fw-collector-proof) trả 404 trước khi chạm DB; local vẫn giữ để chạy bộ test cũ.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Pool } from 'pg';
import { buildApp, nativeOnlyOperations } from '../src/runtime/app.ts';
import type { Config } from '../src/runtime/config.ts';
import { contract, revision } from '../src/runtime/contracts.ts';
import { token } from '../src/runtime/crypto.ts';

const config = (mode: Config['mode'], origin: string): Config => ({
  profile: 'user', mode, databaseUrl: '', origin, pepper: Buffer.alloc(32, 3), replayKey: Buffer.alloc(32, 4), local: mode !== 'production', recoveryEpoch: 0,
});
let queries = 0;
const stubPool = (() => {
  const run = async (sql: string) => { queries++; return sql.includes('read_state') ? { rows: [{ epoch: 0, locked: false, maintenance: false }], rowCount: 1 } : { rows: [], rowCount: 0 }; };
  return { query: run, async connect() { return { query: run, on() {}, removeListener() {}, release() {} }; }, async end() {} } as unknown as Pool;
})();
const path = (op: string) => Object.entries(contract.paths).find(([, v]: any) => v.post?.operationId === op)![0];
const envelope = (op: string, input: unknown = {}) => ({
  contractVersion: '2.0.0', requestId: token(), workspaceId: null, operationId: op, input,
  mutation: contract.components.schemas[op + 'Request'].properties.mutation.type === 'null' ? null
    : { idempotencyKey: token(), expectedWorkspaceVersion: null, expectedObjectVersions: {}, previewToken: null },
});
const post = (app: Awaited<ReturnType<typeof buildApp>>, op: string, headers: Record<string, string>, input: unknown = {}) =>
  app.inject({ method: 'POST', url: path(op), payload: envelope(op, input), headers: { 'x-fw-contract-revision': revision, 'content-type': 'application/json', ...headers } });

test('production: mọi thao tác native/collector và mọi request mang proof hoặc Bearer đều 404, không chạm DB', async () => {
  const app = await buildApp(config('production', 'https://finweave.pages.dev'), stubPool, { async send() {} });
  try {
    const before = queries;
    for (const op of nativeOnlyOperations) {
      const res = await post(app, op, { 'x-fw-client': 'android' });
      assert.equal(res.statusCode, 404, op);
      assert.equal(res.json().code, 'NOT_FOUND', op);
    }
    const native = { 'x-fw-client': 'android' };
    assert.equal((await post(app, 'signIn', native, { email: 'a@example.com', password: 'x'.repeat(16), installationPublicKey: 'k' })).statusCode, 404, 'signIn kiểu Android');
    assert.equal((await post(app, 'getSession', { authorization: 'Bearer ' + 'A'.repeat(43) })).statusCode, 404, 'Bearer của phiên native');
    assert.equal((await post(app, 'getSession', { 'x-fw-native-proof': 'a.b', origin: 'https://finweave.pages.dev', 'x-fw-client': 'web' })).statusCode, 404);
    assert.equal((await post(app, 'listSources', { 'x-fw-collector-proof': 'a.b' })).statusCode, 404);
    // Route ngoài hợp đồng cũng không nhận proof native/collector.
    assert.equal((await app.inject({ method: 'GET', url: '/v2/tag-rules', headers: { 'x-fw-native-proof': 'a.b' } })).statusCode, 404);
    assert.equal((await app.inject({ method: 'POST', url: '/v2/ai/agent', headers: { 'x-fw-collector-proof': 'a.b', 'content-type': 'application/json' }, payload: '{}' })).statusCode, 404);
    assert.equal(queries, before, 'bị chặn trước khi chạm DB');

    // Web vẫn chạy: không cookie thì 401 chứ không phải 404; listDevices/revokeDevice còn mở cho web.
    const web = { 'x-fw-client': 'web', origin: 'https://finweave.pages.dev' };
    assert.equal((await post(app, 'getSession', web)).statusCode, 401);
    assert.notEqual((await post(app, 'listDevices', web, { page: { cursor: null, pageSize: 10 } })).statusCode, 404);
  } finally { await app.close(); }
});

test('synthetic-local: đường native vẫn còn để chạy bộ test tích hợp cũ', async () => {
  const app = await buildApp(config('synthetic-local', 'http://127.0.0.1:4310'), stubPool, { async send() {} });
  try {
    const res = await post(app, 'verifyNativeIdentityChallenge', { 'x-fw-client': 'android' }, { challengeId: 'c', code: '000000' });
    assert.notEqual(res.statusCode, 404);
  } finally { await app.close(); }
});
