// Tái hiện các lỗi máy chủ tìm được khi UAT trên bản thật ngày 25/12/2026 (chạy với PostgreSQL thật, không gọi model).
import test from 'node:test';
import assert from 'node:assert/strict';
import { canRunCluster, startProdLikeApp, vnShiftDays, vnToday, type ProdApp } from './prod-bugs/harness.ts';

const envelope = (operationId: string, workspaceId: string, input: unknown, mutation: unknown = null) => ({ contractVersion: '2.0.0', requestId: 'uat-' + Math.random().toString(36).slice(2, 12), workspaceId, operationId, input, mutation });

const threeMonthsStart = () => { const [y, m] = vnToday().split('-').map(Number); return new Date(Date.UTC(y!, m! - 3, 1)).toISOString().slice(0, 10); };

test('UAT 25/12: máy chủ', { skip: !canRunCluster && 'cần Postgres', timeout: 300_000 }, async (t) => {
  const saved = { gemini: process.env.GEMINI_API_KEY, openrouter: process.env.OPENROUTER_API_KEY };
  delete process.env.GEMINI_API_KEY;
  delete process.env.OPENROUTER_API_KEY;
  let app: ProdApp | undefined;
  try {
    app = await startProdLikeApp('uat-2512');
    const A = app, ws = A.sandbox.workspaceId as string, db = A.cluster.admin;
    const { contract } = await import('../src/runtime/contracts.ts');
    const rpc = async (op: string, input: unknown, mutation: unknown = null) => {
      await A.clearRates();
      const path = Object.entries(contract.paths).find(([, v]: any) => v.post?.operationId === op)![0];
      const r = await A.call('POST', path, envelope(op, ws, input, mutation));
      return { status: r.statusCode, body: r.json() as any };
    };
    const version = async () => Number((await db.query('SELECT version FROM fw_finance.workspaces WHERE id=$1', [ws])).rows[0].version);
    const cash = async () => (await A.ledger.cashBalances()).reduce((s, a) => s + a.balance, 0);
    const account = (await A.ledger.cashBalances())[0]!;
    const execute = async (toolName: string, args: Record<string, unknown>, idempotencyKey: string) => {
      await A.clearRates();
      const r = await A.call('POST', '/v2/ai/tool-execute', { workspaceId: ws, toolName, idempotencyKey, stepUpConfirmed: true, args: { ...args, expectedWorkspaceVersion: await version() } });
      return { status: r.statusCode, body: r.json() as any };
    };
    const undo = async (id: string) => {
      await A.clearRates();
      const r = await A.call('POST', `/v2/ai/actions/${id}/undo`, { workspaceId: ws });
      return { status: r.statusCode, body: r.json() as any };
    };
    const actions = async () => (await A.call('GET', `/v2/ai/actions?workspaceId=${ws}`)).json().actions as any[];
    const expense = (amountVnd: number, description: string) => ({ kind: 'expense', accountId: account.accountId, amountVnd, category: 'Ăn uống', description, date: vnToday() });

    await t.test('B28: Hoàn tác khoản Trợ lý vừa ghi thì sổ trở về như cũ, và lịch sử đọc từ CSDL', async () => {
      const before = await cash();
      const saved = await execute('add_transaction', expense(45_000, 'Bún chả UAT'), 'ai-tool:t1');
      assert.equal(saved.status, 200, JSON.stringify(saved.body));
      assert.equal(await cash(), before - 45_000);
      assert.equal(saved.body.undo, undefined, 'bản chụp để hoàn tác không trả về trình duyệt');
      const action = (await actions()).find((a) => a.idempotencyKey === 'ai-tool:t1');
      assert.equal(action.status, 'applied');
      assert.equal(action.undoable, true);
      const done = await undo(action.id);
      assert.equal(done.status, 200, JSON.stringify(done.body));
      assert.equal(await cash(), before, 'số dư phải trở về như trước khi ghi');
      assert.equal((await actions()).find((a) => a.id === action.id).status, 'undone');
      const events = (await A.ledger.events()).filter((e) => e.description?.includes('Bún chả UAT'));
      assert.deepEqual(events.map((e) => [e.posting, Boolean(e.reversalOf)]).sort(), [['posted', true], ['reversed', false]]);
      assert.equal((await undo(action.id)).status, 200);
      assert.equal(await cash(), before, 'bấm Hoàn tác lần hai không đảo thêm');
    });

    await t.test('khoản ghi trước khi có hoàn tác tự động thì danh sách không hiện nút Hoàn tác', async () => {
      await execute('add_transaction', expense(20_000, 'Khoản cũ'), 'ai-tool:cu');
      const find = async () => (await actions()).find((a) => a.idempotencyKey === 'ai-tool:cu');
      const before = await find();
      assert.equal(before.undoable, true);
      await db.query("UPDATE fw_finance.commands SET result = result - 'undo' WHERE workspace_id=$1 AND key='ai-tool:cu'", [ws]);
      const old = await find();
      assert.equal(old.undoable, false);
      assert.match(old.nonUndoableNotice, /mở Giao dịch/);
      assert.equal((await undo(old.id)).status, 400);
    });

    await t.test('B29: gửi lại cùng một thẻ đề xuất không ghi trùng', async () => {
      const before = await cash();
      await execute('add_transaction', expense(30_000, 'Trà đào'), 'ai-tool:t2');
      const again = await execute('add_transaction', expense(30_000, 'Trà đào'), 'ai-tool:t2');
      assert.equal(again.body.idempotentReplay, true);
      assert.equal(await cash(), before - 30_000);
      assert.equal((await undo((await actions()).find((a) => a.idempotencyKey === 'ai-tool:t2').id)).status, 200);
      assert.equal(await cash(), before);
    });

    await t.test('B28: khoản đã sửa sau đó thì không hoàn tác đè lên', async () => {
      const added = await execute('add_transaction', expense(50_000, 'Cơm trưa'), 'ai-tool:t3');
      const edited = await execute('update_transaction', { eventId: added.body.eventId, amountVnd: 55_000 }, 'ai-tool:t4');
      assert.equal(edited.status, 200, JSON.stringify(edited.body));
      const list = await actions(), before = await cash();
      const refused = await undo(list.find((a) => a.idempotencyKey === 'ai-tool:t3').id);
      assert.equal(refused.status, 409);
      assert.match(refused.body.message, /đã được sửa hoặc xóa/);
      assert.equal(await cash(), before);
      const back = await undo(list.find((a) => a.idempotencyKey === 'ai-tool:t4').id);
      assert.equal(back.status, 200, JSON.stringify(back.body));
      assert.equal(await cash(), before + 5_000, 'trả lại 50.000 ₫ như trước khi sửa');
    });

    await t.test('B28: hoàn tác xóa giao dịch, ngân sách, kế hoạch và sổ nợ', async () => {
      const added = await execute('add_transaction', expense(70_000, 'Vé xem phim'), 'ai-tool:t5');
      const before = await cash();
      const removed = await execute('delete_transaction', { eventId: added.body.eventId }, 'ai-tool:t6');
      assert.equal(removed.status, 200, JSON.stringify(removed.body));
      assert.equal(await cash(), before + 70_000);
      const list = await actions();
      assert.equal((await undo(list.find((a) => a.idempotencyKey === 'ai-tool:t6').id)).status, 200);
      assert.equal(await cash(), before);

      const budgetOf = async () => (await db.query("SELECT payload FROM fw_business.budgets WHERE workspace_id=$1 AND id='BUDGET_2027-03'", [ws])).rows[0]?.payload?.categories ?? null;
      const b1 = await execute('create_budget', { month: '2027-03', category: 'Ăn uống', amountVnd: 2_000_000 }, 'ai-tool:b1');
      assert.equal(b1.status, 200, JSON.stringify(b1.body));
      await execute('create_budget', { month: '2027-03', category: 'Ăn uống', amountVnd: 2_500_000 }, 'ai-tool:b2');
      const acts = await actions();
      assert.equal((await undo(acts.find((a) => a.idempotencyKey === 'ai-tool:b1').id)).status, 409, 'ngân sách đã đổi sau đó');
      assert.equal((await undo(acts.find((a) => a.idempotencyKey === 'ai-tool:b2').id)).status, 200);
      assert.equal(Number((await budgetOf())[0].amount), 2_000_000);

      const debt = await execute('manage_debts_shared_funds', { action: 'create', kind: 'lent', counterparty: 'Hùng', amountVnd: 2_000_000, note: 'Hùng vay 2 triệu' }, 'ai-tool:d1');
      assert.equal(debt.status, 200, JSON.stringify(debt.body));
      const row = (await db.query('SELECT kind,title,status FROM fw_commerce.debts_and_shared_funds WHERE workspace_id=$1 AND id=$2', [ws, debt.body.data.id])).rows[0];
      assert.deepEqual(row, { kind: 'receivable', title: 'Hùng vay 2 triệu', status: 'open' });
      assert.equal((await undo((await actions()).find((a) => a.idempotencyKey === 'ai-tool:d1').id)).status, 200);
      assert.equal((await db.query('SELECT status FROM fw_commerce.debts_and_shared_funds WHERE id=$1', [debt.body.data.id])).rows[0].status, 'cancelled');

      const due = vnShiftDays(400), start = vnShiftDays(5);
      const plan = await execute('create_plan_and_aim', { goalInput: { name: 'Quỹ thử', target: { value: '12000000', currency: 'VND' }, due, contributionSchedule: { amount: { value: '1000000', currency: 'VND' }, start, dayOfMonth: 10, skipMonths: [] } }, planItemInput: { name: 'Góp quỹ thử', start, end: due, dayOfMonth: 10 } }, 'ai-tool:p1');
      assert.equal(plan.status, 200, JSON.stringify(plan.body));
      const back = await undo((await actions()).find((a) => a.idempotencyKey === 'ai-tool:p1').id);
      assert.equal(back.status, 200, JSON.stringify(back.body));
      assert.equal((await db.query('SELECT payload FROM fw_business.goals WHERE id=$1', [plan.body.goalId])).rows[0].payload.status, 'archived');
      assert.equal((await db.query('SELECT payload FROM fw_business.plans WHERE id=$1', [plan.body.planItemId])).rows[0].payload.archived, true);
    });

    await t.test('B1: thêm và lưu trữ tài khoản khi sổ đã có ngân sách, mục tiêu, kế hoạch', async () => {
      const objects: Record<string, number> = {};
      const reload = async () => {
        for (const table of ['fw_finance.accounts', 'fw_finance.event_heads', 'fw_business.budgets', 'fw_business.goals', 'fw_business.plans']) {
          for (const r of (await db.query(`SELECT id, version FROM ${table} WHERE workspace_id=$1`, [ws])).rows) objects[r.id] = r.version;
        }
      };
      const mutate = async (op: string, input: unknown) => {
        await reload();
        const expectedWorkspaceVersion = await version(), key = 'uat-' + Math.random().toString(36).slice(2, 12);
        const preview = await rpc('previewMutation', { operationId: op, input, expectedWorkspaceVersion, expectedObjectVersions: objects }, { idempotencyKey: key + 'p', expectedWorkspaceVersion, expectedObjectVersions: {}, previewToken: null });
        assert.equal(preview.status, 200, op + ' xem trước: ' + JSON.stringify(preview.body).slice(0, 400));
        return rpc(op, input, { idempotencyKey: key, expectedWorkspaceVersion, expectedObjectVersions: objects, previewToken: preview.body.data.previewToken });
      };
      const made = await mutate('createAccount', { name: 'Ví thử UAT', kind: 'wallet', opening: { value: '0', currency: 'VND' }, openingDate: vnToday() });
      assert.equal(made.status, 200, JSON.stringify(made.body).slice(0, 400));
      assert.ok(Object.keys(objects).some((id) => id.startsWith('BUDGET_')), 'sổ mẫu phải có ngân sách để tái hiện lỗi');
      const archived = await mutate('archiveAccount', { id: made.body.data.affectedIds[0], reason: 'Thử lưu trữ' });
      assert.equal(archived.status, 200, JSON.stringify(archived.body).slice(0, 400));
    });

    await t.test('R8: sang ngày mới mà chưa ghi gì thì "hôm nay" của sổ vẫn là hôm nay', async () => {
      await db.query('ALTER TABLE fw_business.facts DISABLE TRIGGER USER');
      await db.query("UPDATE fw_business.facts SET recorded_at=recorded_at-interval '3 days' WHERE workspace_id=$1 AND version=$2", [ws, await version()]);
      const snap = await rpc('getPresentationSnapshot', {});
      const clock = snap.body.data.data.clock as string;
      assert.equal(new Date(Date.parse(clock) + 7 * 3_600_000).toISOString().slice(0, 10), vnToday());
      // Đọc lại cùng phiên bản trong ngày phải ra đúng mốc giờ cũ, nếu không bản xem trước và thẻ đang mở bị coi là đã cũ.
      assert.equal((await rpc('getPresentationSnapshot', {})).body.data.data.clock, clock);
    });

    await t.test('B30: Tiêu được của Trợ lý trừ phần đã để dành cho mục tiêu, như Tổng quan', async () => {
      const goal = (await db.query("SELECT id FROM fw_business.goals WHERE workspace_id=$1 AND payload->>'status'='active' LIMIT 1", [ws])).rows[0];
      const rich = (await A.ledger.cashBalances()).sort((a, b) => b.balance - a.balance)[0]!;
      const before = await A.briefing();
      await db.query("INSERT INTO fw_business.allocations(workspace_id,id,goal_id,account_id,amount,business_date) VALUES($1,'uat-al',$2,$3,1000000,$4)", [ws, goal.id, rich.accountId, vnShiftDays(-90)]);
      await db.query('UPDATE fw_finance.workspaces SET version=version+1 WHERE id=$1', [ws]);
      const after = await A.briefing();
      assert.equal(after.availableCashVnd, before.availableCashVnd, 'Tiền hiện có không đổi');
      assert.equal(before.safeToSpendVnd - after.safeToSpendVnd, 1_000_000);
      const answer = await A.ask('Hôm nay mình tiêu được bao nhiêu?');
      assert.match(answer.body.narrative ?? '', /1\.000\.000 ₫ đã để dành cho mục tiêu/);
    });

    await t.test('B31: lượt đã bấm Dừng không lưu câu trả lời vào cuộc trò chuyện', async () => {
      const messages = async () => Number((await db.query('SELECT count(*)::int AS n FROM fw_assistant.messages WHERE workspace_id=$1', [ws])).rows[0].n);
      const before = await messages();
      await A.clearRates();
      assert.equal((await A.call('POST', '/v2/ai/turns/turn-uat-0001/cancel', {})).statusCode, 200);
      const stopped = await A.call('POST', '/v2/ai/agent', { workspaceId: ws, question: 'Tháng này chi bao nhiêu?', turnId: 'turn-uat-0001' });
      assert.equal(stopped.statusCode, 200, stopped.body);
      assert.equal(await messages(), before);
      await A.call('POST', '/v2/ai/agent', { workspaceId: ws, question: 'Tháng này chi bao nhiêu?', turnId: 'turn-uat-0002' });
      assert.equal(await messages(), before + 1);
    });

    await t.test('B32: câu hỏi ba tháng qua đúng đường của Trợ lý', async () => {
      const answer = await A.ask('Ba tháng gần đây mình chi bao nhiêu?');
      const spent = (await A.ledger.events()).filter((e) => e.kind === 'expense' && e.posting === 'posted' && !e.reversalOf && !/^\[ĐÃ/.test(e.description ?? '') && e.date <= vnToday() && e.date >= threeMonthsStart());
      const refunds = (await A.ledger.events()).filter((e) => e.kind === 'refund' && e.posting === 'posted' && !e.reversalOf && e.date <= vnToday() && e.date >= threeMonthsStart());
      const total = spent.reduce((s, e) => s + e.amount, 0) - refunds.reduce((s, e) => s + e.amount, 0);
      assert.ok((answer.body.narrative ?? '').includes(new Intl.NumberFormat('vi-VN').format(total) + ' ₫'), answer.raw.slice(0, 600));
    });

    // Ba ca dưới gọi đúng đường, đúng tiêu đề mà finweave-web/src/services/privacy-api.ts gửi.
    await t.test('B22: cấp rồi thu hồi quyền hỗ trợ, đọc lại ra đúng trạng thái', async () => {
      await A.clearRates();
      const url = `/v2/privacy/support-access?workspaceId=${ws}`;
      const read = async () => { const r = await A.call('GET', url); assert.equal(r.statusCode, 200, r.body); return r.json() as any; };
      assert.equal((await read()).active, false);
      const granted = await A.call('POST', '/v2/privacy/support-access', { workspaceId: ws });
      assert.equal(granted.statusCode, 200, granted.body);
      assert.equal((await read()).active, true);
      const revoked = await A.call('DELETE', url);
      assert.equal(revoked.statusCode, 200, revoked.body);
      assert.equal((await read()).active, false);
    });

    await t.test('B38: liên kết xuất dữ liệu cần xác thực lại và chỉ tải được một lần', async () => {
      await A.clearRates();
      const create = () => A.call('POST', '/v2/privacy/export-link', { workspaceId: ws, format: 'json' });
      await db.query('UPDATE fw_auth.sessions SET reauth_at=NULL');
      assert.notEqual((await create()).statusCode, 200);
      await db.query('UPDATE fw_auth.sessions SET reauth_at=clock_timestamp()');
      const link = await create();
      assert.equal(link.statusCode, 200, link.body);
      const url = (link.json() as any).downloadUrl as string;
      const file = await A.call('GET', url);
      assert.equal(file.statusCode, 200, file.body.slice(0, 300));
      assert.ok(Object.keys(JSON.parse(file.body)).length > 0);
      assert.equal((await A.call('GET', url)).statusCode, 410);
    });

    await t.test('B39: hẹn xóa tài khoản rồi hủy, đọc lại thấy đã hủy', async () => {
      await A.clearRates();
      const status = async () => { const r = await A.call('GET', `/v2/privacy/delete/status?workspaceId=${ws}`); assert.equal(r.statusCode, 200, r.body); return r.json() as any; };
      const cancel = () => A.call('POST', '/v2/privacy/delete/cancel', { workspaceId: ws });
      assert.equal((await cancel()).statusCode, 409, 'chưa hẹn xóa thì không có gì để hủy');
      await db.query('UPDATE fw_auth.sessions SET reauth_at=clock_timestamp()');
      const asked = await A.call('POST', '/v2/privacy/delete', { workspaceId: ws, mode: 'account_7d', confirmPhrase: 'XOA TAI KHOAN' });
      assert.equal(asked.statusCode, 200, asked.body);
      assert.equal((await status()).status, 'frozen');
      const done = await cancel();
      assert.equal(done.statusCode, 200, done.body);
      assert.equal((await status()).status, 'cancelled');
    });
  } finally {
    await app?.close();
    if (saved.gemini !== undefined) process.env.GEMINI_API_KEY = saved.gemini;
    if (saved.openrouter !== undefined) process.env.OPENROUTER_API_KEY = saved.openrouter;
  }
});
