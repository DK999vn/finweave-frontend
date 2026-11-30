// P1-11: pipeline deploy Cloud Run. Logic smoke và chuyển traffic/tự quay lại chạy thử được không cần GCP.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root } from '../src/pins.ts';
import { runSmoke } from '../scripts/deploy-smoke.ts';
import { promote, servingRevision, type Gcloud } from '../scripts/deploy-traffic.ts';

const describeJson = (rev: string) => JSON.stringify({ status: { traffic: [{ revisionName: rev, percent: 100 }, { tag: 'c-old', revisionName: 'x', percent: 0 }] } });

function fakeGcloud(opts: { failOn?: (args: string[]) => boolean } = {}) {
  const calls: string[][] = [];
  const gcloud: Gcloud = async args => {
    calls.push(args);
    if (opts.failOn?.(args)) throw Error('gcloud failed');
    if (args[2] === 'describe') return describeJson(`${args[3]}-00041-old`);
    return '';
  };
  return { gcloud, calls };
}
const smokeResult = (ok: boolean) => ({ ok, base: 'https://finweave.pages.dev', checks: [] });

test('promote: chuyển 100% traffic sang tag cho cả hai service, smoke công khai xanh thì giữ', async () => {
  const g = fakeGcloud();
  const result = await promote({ services: ['fw-user', 'fw-ops'], tag: 'c-abc1234', region: 'asia-southeast1', publicUrl: 'https://finweave.pages.dev', gcloud: g.gcloud, smoke: async () => smokeResult(true) });
  assert.equal(result.ok, true);
  assert.equal(result.rolledBack, false);
  assert.deepEqual(result.previous, { 'fw-user': 'fw-user-00041-old', 'fw-ops': 'fw-ops-00041-old' });
  const updates = g.calls.filter(c => c[2] === 'update-traffic').map(c => `${c[3]} ${c.find(a => a.startsWith('--to-'))}`);
  assert.deepEqual(updates, ['fw-user --to-tags=c-abc1234=100', 'fw-ops --to-tags=c-abc1234=100']);
});

test('promote: smoke công khai hỏng thì tự quay mọi service về revision cũ (§7.2)', async () => {
  const g = fakeGcloud();
  const result = await promote({ services: ['fw-user', 'fw-ops'], tag: 'c-abc1234', region: 'asia-southeast1', publicUrl: 'https://finweave.pages.dev', gcloud: g.gcloud, smoke: async () => smokeResult(false) });
  assert.equal(result.ok, false);
  assert.equal(result.rolledBack, true);
  assert.equal(result.error, 'PUBLIC_SMOKE_FAILED');
  const rollbacks = g.calls.filter(c => c.some(a => a.startsWith('--to-revisions='))).map(c => `${c[3]} ${c.find(a => a.startsWith('--to-revisions='))}`);
  assert.deepEqual(rollbacks, ['fw-user --to-revisions=fw-user-00041-old=100', 'fw-ops --to-revisions=fw-ops-00041-old=100']);
});

test('promote: chuyển traffic service thứ hai lỗi thì quay cả service đã chuyển', async () => {
  const g = fakeGcloud({ failOn: args => args[2] === 'update-traffic' && args[3] === 'fw-ops' && args.some(a => a.startsWith('--to-tags')) });
  let smoked = false;
  const result = await promote({ services: ['fw-user', 'fw-ops'], tag: 'c-abc1234', region: 'r', publicUrl: 'https://x', gcloud: g.gcloud, smoke: async () => { smoked = true; return smokeResult(true); } });
  assert.equal(result.rolledBack, true);
  assert.match(result.error!, /^UPDATE_TRAFFIC_FAILED/);
  assert.equal(smoked, false);
  assert.ok(g.calls.some(c => c[3] === 'fw-user' && c.includes('--to-revisions=fw-user-00041-old=100')));
});

test('servingRevision: không có revision nào giữ 100% traffic thì dừng, không đoán', async () => {
  const gcloud: Gcloud = async () => JSON.stringify({ status: { traffic: [{ revisionName: 'a', percent: 50 }, { revisionName: 'b', percent: 50 }] } });
  await assert.rejects(servingRevision(gcloud, 'fw-user', 'r'), /NO_SINGLE_SERVING_REVISION/);
});

test('smoke trên URL tag: gửi ID token + X-FW-Edge-Auth, kiểm /health, /ready, /version đúng SHA', async () => {
  const seen: { path: string; headers: Headers }[] = [];
  const fetcher = (async (input: URL, init?: RequestInit) => {
    const path = new URL(input).pathname;
    seen.push({ path, headers: new Headers(init?.headers) });
    const body = path === '/health' ? { healthy: true } : path === '/ready' ? { ready: true } : { sha: 'abc' };
    return new Response(JSON.stringify(body), { status: 200 });
  }) as unknown as typeof fetch;
  const ok = await runSmoke({ base: 'https://c-abc---fw-user.a.run.app', expectSha: 'abc', idToken: 'tok', edgeAuth: 'edge', fetcher, delayMs: 0 });
  assert.equal(ok.ok, true);
  assert.deepEqual(seen.map(s => s.path), ['/health', '/ready', '/version']);
  for (const s of seen) {
    assert.equal(s.headers.get('X-Serverless-Authorization'), 'Bearer tok');
    assert.equal(s.headers.get('X-FW-Edge-Auth'), 'edge');
  }
  const wrong = await runSmoke({ base: 'https://x', expectSha: 'def', fetcher, attempts: 2, delayMs: 0 });
  assert.equal(wrong.ok, false);
  assert.match(wrong.checks.find(c => c.path === '/version')!.detail, /sha=abc, cần def/);
});

test('smoke công khai: chỉ /health qua gateway, không tự gửi header bí mật; thử lại khi cold start', async () => {
  let n = 0;
  const seen: Headers[] = [];
  const fetcher = (async (_input: URL, init?: RequestInit) => {
    seen.push(new Headers(init?.headers));
    n++;
    return n < 3 ? new Response('{}', { status: 503 }) : new Response(JSON.stringify({ healthy: true }), { status: 200 });
  }) as unknown as typeof fetch;
  const r = await runSmoke({ base: 'https://finweave.pages.dev', publicGateway: true, idToken: 'tok', edgeAuth: 'edge', fetcher, attempts: 5, delayMs: 0 });
  assert.equal(r.ok, true);
  assert.equal(n, 3);
  assert.ok(seen.every(h => !h.has('X-FW-Edge-Auth') && !h.has('X-Serverless-Authorization')));
});

test('workflow deploy-production.yml: đúng thứ tự §7.1, một lần deploy tại một lúc, DEPLOY_FREEZE, chỉ main', async () => {
  const wf = await readFile(resolve(root, '.github/workflows/deploy-production.yml'), 'utf8');
  assert.match(wf, /concurrency:\s*\r?\n\s+group: production\s*\r?\n\s+cancel-in-progress: false/);
  assert.match(wf, /vars\.DEPLOY_FREEZE == 'true'/);
  assert.match(wf, /vars\.ENABLE_CLOUD_RUN_DEPLOY == 'true'/);
  assert.match(wf, /workflows: \[Verify FinWeave\]/);
  assert.match(wf, /github\.event\.workflow_run\.head_repository\.full_name == github\.repository/, 'chặn workflow_run từ fork');
  const needs = (job: string) => new RegExp(`\\n  ${job}:[\\s\\S]*?needs: ([^\\r\\n]+)`).exec(wf)?.[1];
  assert.equal(needs('image'), 'gate');
  assert.equal(needs('migrate'), '[gate, image]');
  assert.equal(needs('candidate'), '[gate, image, migrate]');
  assert.equal(needs('promote'), '[gate, candidate]');
  assert.equal(needs('web'), '[gate, promote]');
  assert.equal(needs('record'), '[gate, web]');
  assert.match(wf, /--no-traffic --tag="c-\$\{\{ needs\.gate\.outputs\.sha7 \}\}"/);
  assert.match(wf, /pnpm migrate:neon:rehearsal[\s\S]*pnpm migrate:neon\b/, 'diễn tập trước khi chạy thật');
  assert.match(wf, /exit-code: '1'/, 'Trivy phải chặn được');
  assert.match(wf, /deploy --config infra\/cloudflare\/wrangler\.toml/, 'deploy Worker cron (G-D-13)');
  // M00-T03: ID token của smoke dùng custom audience khai báo trong manifest Cloud Run, không dùng URL service.
  const audiences = [...wf.matchAll(/id_token_audience: ([^\r\n]+)/g)].map(m => m[1]);
  assert.deepEqual(audiences, ['fw-user', 'fw-ops']);
  for (const svc of audiences) {
    const manifest = await readFile(resolve(root, `infra/gcp/${svc}.yaml`), 'utf8');
    assert.ok(manifest.includes(`run.googleapis.com/custom-audiences: '["${svc}"]'`), `${svc}.yaml phải khai báo custom audience ${svc}`);
  }
  const old = await readFile(resolve(root, '.github/workflows/ci-cd-production.yml'), 'utf8');
  assert.match(old, /vars\.ENABLE_CLOUD_RUN_DEPLOY != 'true'/, 'workflow cũ không deploy Pages lần hai');
});
