// Máy chủ thật cho test của web (finweave-web/tests/doi-soat-may-chu.unit.test.ts): Postgres thật, API thật, một chủ sổ
// đã đăng nhập. Web tự gửi yêu cầu bằng mã của nó, nên bắt được lỗi mà test backend tự gửi version không thấy.
// Chạy bằng child_process.fork; nói chuyện với tiến trình cha qua IPC.
import { Pool } from 'pg';
import { startCluster } from '../scripts/runtime-cluster.ts';
import { buildApp } from '../src/runtime/app.ts';
import { AsyncPipeline } from '../src/runtime/async-pipeline.ts';
import { contract, revision } from '../src/runtime/contracts.ts';
import { token } from '../src/runtime/crypto.ts';

type Seed = { workspace: string; type: string; title: string; eventId?: string | null; accountId?: string | null; observed?: string; variance?: string };

const cluster = await startCluster('web-server-' + Date.now());
const pool = new Pool({ connectionString: cluster.configs.user.databaseUrl, max: 8 });
pool.on('error', () => {});
const mails: any[] = [];
// Như bản thật (main.ts): không có tiến trình worker riêng, job chạy ngay trong máy chủ web bằng chính quyền CSDL của web.
const ingestion = new AsyncPipeline(pool, 'ingestion');
const app = await buildApp(cluster.configs.user, pool, { async send(m: any) { mails.push(m); } } as any, () => {}, { inlineWorkers: { runIngestion: () => ingestion.runOnce() } } as any);
const origin = cluster.configs.user.origin;
const headers = { 'content-type': 'application/json', 'x-fw-contract-revision': revision, 'x-fw-client': 'web', origin };

async function identity(op: string, input: any) {
  const url = Object.entries(contract.paths).find(([, p]: any) => p.post?.operationId === op)![0];
  const payload = { contractVersion: '2.0.0', requestId: token(), operationId: op, workspaceId: null, input, mutation: { idempotencyKey: token(), expectedWorkspaceVersion: null, expectedObjectVersions: {}, previewToken: null } };
  const reply = await app.inject({ method: 'POST', url, headers, payload });
  if (reply.statusCode !== 200) throw Error(op + ': ' + reply.body);
  return reply;
}

// Tài khoản tạm trong Postgres tạm; mật khẩu sinh ngẫu nhiên và mất theo tiến trình.
const password = 'Aa1!' + token();
const email = `web-${Date.now()}@owner.test`;
const started = await identity('registerIdentity', { email, name: 'Chủ sổ thử', password, passwordConfirmation: password, syntheticAcknowledgement: true, installationPublicKey: null });
const verified = await identity('verifyIdentityChallenge', { challengeId: started.json().data.challengeId, code: mails.at(-1).code });
const cookie = (verified.headers['set-cookie'] as string[]).map((x) => x.split(';')[0]).join('; ');
const base = await app.listen({ port: 0, host: '127.0.0.1' });

/** Mục cần xem do job nền hoặc bản cũ tạo ra: chèn thẳng vào CSDL, giống dữ liệu đang có trên bản thật. */
async function seed(s: Seed) {
  const id = token();
  const vnd = (value?: string) => (value === undefined ? null : { value, currency: 'VND' });
  await cluster.admin.query('INSERT INTO fw_finance.reviews(workspace_id,id,payload) VALUES($1,$2,$3)', [s.workspace, id, { type: s.type, title: s.title, status: 'open', eventId: s.eventId ?? null, holdingId: null, accountId: s.accountId ?? null, variance: vnd(s.variance), observed: vnd(s.observed), rawEvidenceId: null }]);
  await cluster.admin.query('UPDATE fw_finance.workspaces SET version=version+1 WHERE id=$1', [s.workspace]);
  return id;
}

let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  await app.close();
  await pool.end();
  await cluster.stop();
  process.exit(0);
}

process.on('message', (m: any) => {
  if (m.kind === 'stop') return void close();
  void (m.kind === 'seed' ? seed(m.input) : cluster.admin.query(m.sql, m.values).then((r) => r.rows)).then(
    (result) => process.send!({ id: m.id, result }),
    (error) => process.send!({ id: m.id, error: (error as Error).message }),
  );
});
process.on('disconnect', () => void close());
process.send!({ ready: { base, origin, cookie } });
