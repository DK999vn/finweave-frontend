// Hạn mức lượt AI chạy thật qua /v2/ai/agent và PostgreSQL (Postgres nhúng trên Windows, FINWEAVE_PG_INTEGRATION=1 trên Linux).
// Không gọi model: không có khóa AI nên Trợ lý trả lời bằng nhánh tất định; hạn mức vẫn tính như thật.
import test from 'node:test';
import assert from 'node:assert/strict';
import { canRunCluster, startProdLikeApp, type ProdApp } from './prod-bugs/harness.ts';

const saved = {
  daily: process.env.FW_AI_DAILY_LIMIT,
  weekly: process.env.FW_AI_WEEKLY_LIMIT,
  unlimited: process.env.FW_AI_UNLIMITED_EMAILS,
  gemini: process.env.GEMINI_API_KEY,
  openrouter: process.env.OPENROUTER_API_KEY,
};
const restoreEnv = () => {
  for (const [k, v] of Object.entries({
    FW_AI_DAILY_LIMIT: saved.daily,
    FW_AI_WEEKLY_LIMIT: saved.weekly,
    FW_AI_UNLIMITED_EMAILS: saved.unlimited,
    GEMINI_API_KEY: saved.gemini,
    OPENROUTER_API_KEY: saved.openrouter,
  })) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
};

test('hạn mức lượt AI theo tài khoản, nhật ký và tài khoản không giới hạn', { skip: !canRunCluster && 'cần Postgres', timeout: 300_000 }, async (t) => {
  delete process.env.GEMINI_API_KEY;
  delete process.env.OPENROUTER_API_KEY;
  let app: ProdApp | undefined;
  try {
    app = await startProdLikeApp('ai-quota');
    const db = app.cluster.admin;
    const subject = (await db.query(`SELECT subject_id FROM fw_finance.workspaces WHERE id = $1`, [app.sandbox.workspaceId])).rows[0].subject_id as string;
    const email = (await db.query(`SELECT email FROM fw_auth.identities WHERE id = $1`, [subject])).rows[0].email as string;
    const rows = async () =>
      (await db.query(`SELECT outcome, endpoint, finished_at, model_calls FROM fw_auth.ai_usage WHERE subject_id = $1 ORDER BY created_at, id`, [subject])).rows;

    await t.test('hết 2 lượt/ngày thì lượt thứ 3 bị chặn bằng QUOTA_EXCEEDED và câu báo tiếng Việt', async () => {
      process.env.FW_AI_DAILY_LIMIT = '2';
      process.env.FW_AI_WEEKLY_LIMIT = '100';
      delete process.env.FW_AI_UNLIMITED_EMAILS;
      const a = await app!.ask('tháng này tiêu bao nhiêu rồi');
      const b = await app!.ask('chào bạn');
      assert.equal(a.status, 200, a.raw);
      assert.equal(b.status, 200, b.raw);
      const c = await app!.ask('cảm ơn nhé');
      assert.equal(c.status, 429, c.raw);
      const err = JSON.parse(c.raw);
      assert.equal(err.code, 'QUOTA_EXCEEDED');
      assert.match(err.message, /Bạn đã dùng hết 2 lượt hỏi Trợ lý AI hôm nay\. Lượt mới mở lại lúc 00:00 /);
      assert.ok(err.retryAfterSeconds >= 1 && err.retryAfterSeconds <= 86_400);
    });

    await t.test('mọi lượt đều có trong nhật ký, kể cả lượt bị chặn; lượt đã trả lời có giờ kết thúc', async () => {
      const r = await rows();
      assert.deepEqual(r.map((x) => x.outcome), ['counted', 'counted', 'blocked']);
      assert.ok(r.every((x) => x.endpoint === 'agent'));
      assert.ok(r[0].finished_at && r[1].finished_at, 'lượt đã chạy được cập nhật sau khi trả lời');
      assert.equal(r[0].model_calls, 0, 'không có khóa AI thì không gọi model nào');
      assert.equal(r[2].finished_at, null, 'lượt bị chặn không chạy');
    });

    await t.test('lượt bị chặn không bị tính: nâng hạn mức lên 3 thì hỏi được thêm đúng 1 câu', async () => {
      process.env.FW_AI_DAILY_LIMIT = '3';
      assert.equal((await app!.ask('bạn là ai')).status, 200);
      assert.equal((await app!.ask('bạn là ai')).status, 429);
    });

    await t.test('hết lượt tuần thì báo theo tuần', async () => {
      process.env.FW_AI_DAILY_LIMIT = '100';
      process.env.FW_AI_WEEKLY_LIMIT = '3';
      const r = await app!.ask('chào bạn');
      assert.equal(r.status, 429);
      assert.match(JSON.parse(r.raw).message, /hết 3 lượt hỏi Trợ lý AI của tuần này\. Lượt mới mở lại lúc 00:00 thứ Hai /);
    });

    await t.test('tài khoản trong FW_AI_UNLIMITED_EMAILS hỏi tiếp được, và vẫn được ghi nhật ký là unlimited', async () => {
      process.env.FW_AI_UNLIMITED_EMAILS = email.toUpperCase();
      for (let i = 0; i < 3; i++) assert.equal((await app!.ask('chào bạn')).status, 200);
      const r = await rows();
      assert.deepEqual(r.slice(-3).map((x) => x.outcome), ['unlimited', 'unlimited', 'unlimited']);
    });

    await t.test('hạn mức tính riêng từng tài khoản: tài khoản khác vẫn hỏi được', async () => {
      delete process.env.FW_AI_UNLIMITED_EMAILS;
      const other = await app!.openSandbox({ scenario: 'F-MOMO-DEMO', consents: ['transaction_analysis', 'ocr_receipts', 'personalized_advice', 'age_18_plus'] });
      assert.equal((await other.ask('chào bạn')).status, 200);
    });
  } finally {
    restoreEnv();
    await app?.close();
  }
});
