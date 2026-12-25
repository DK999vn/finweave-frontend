// Tái hiện các lỗi tính toán tìm được khi UAT trên bản thật ngày 25/12/2026. Không gọi mạng, không gọi model thật.
import test from 'node:test';
import assert from 'node:assert/strict';
import { executeQueryOnFacts } from '../src/runtime/ai-text-to-sql.ts';
import { computeProactiveHomeSummary } from '../src/runtime/ai-proactive.ts';
import { computeProactiveBriefing } from '../src/runtime/ai-briefing.ts';
import { resolveBudgetCategory } from '../src/runtime/ai-natural-record.ts';
import { exportWorkspaceDataBundle } from '../src/runtime/data-governance.ts';
import { beginAssistantTurn, cancelAssistantTurn } from '../src/runtime/ai-turn-cancel.ts';
import { newAiCallMeter, withAiCallMeter } from '../src/runtime/openrouter-bridge.ts';
import { postGeminiChat } from '../src/runtime/gemini-chain.ts';
import { parsePayday } from '../src/runtime/finance-profile.ts';
import { tryHandleLedgerQa } from '../src/runtime/ai-qa-engine.ts';

const CLOCK = '2026-12-25T03:00:00.000Z';
const event = (id: string, date: string, kind: string, amount: number, category: string, description: string, extra: object = {}) =>
  ({ id, family: id, payload: { date, kind, amount: { value: String(amount), currency: 'VND' }, category, description, accountId: 'bank', posting: 'posted', ...extra } });

function ledger() {
  const events = [event('in10', '2026-10-05', 'income', 15_000_000, 'Thu nhập', 'Lương'), event('mv', '2026-12-10', 'transfer', 5_000_000, '', 'Rút tiền', { toAccountId: 'cash' })];
  // 10 khoản chi mỗi tháng: nhiều hơn 20 dòng nên tổng tính trên trang đã cắt sẽ sai.
  for (const [month, amount] of [['2026-10', 100_000], ['2026-11', 120_000], ['2026-12', 150_000]] as const) {
    for (let d = 1; d <= 10; d++) events.push(event(`${month}-${d}`, `${month}-${String(d).padStart(2, '0')}`, 'expense', amount, d % 2 ? 'Ăn uống' : 'Đi lại', `Khoản ${d}`));
  }
  events.push(event('gone', '2026-12-03', 'expense', 900_000, 'Mua sắm', 'Đã xóa', { posting: 'reversed' }), event('rev', '2026-12-03', 'expense', 900_000, 'Mua sắm', 'Đảo', { reversalOf: 'gone' }));
  return {
    accounts: [{ id: 'bank', payload: { name: 'BIDV', kind: 'bank', opening: { value: '20000000' }, openingDate: '2026-09-01' } }, { id: 'cash', payload: { name: 'Tiền mặt', kind: 'cash', opening: { value: '0' }, openingDate: '2026-09-01' } }],
    events, budgets: [], plans: [], links: [],
    goals: [
      { id: 'g0', payload: { name: 'Mục tiêu cũ', status: 'archived', target: { value: '9000000' }, due: '2027-01-30' } },
      { id: 'g1', payload: { name: 'Quỹ dự phòng', status: 'active', target: { value: '10000000' }, due: '2027-04-30' } },
    ],
    allocations: [{ goal_id: 'g1', account_id: 'bank', amount: '2000000', business_date: '2026-11-01', active: true }],
  };
}

test('B32: hỏi chi ba tháng thì tổng tính trên mọi khoản chi, tách theo tháng, không gồm chuyển tiền', () => {
  for (const q of ['Phân tích chi tiêu ba tháng gần đây của mình', 'Tổng chi tiêu tháng 10, 11, 12', 'Chi tiết chi tiêu từ 01/10/2026 đến 25/12/2026', 'quý này chi bao nhiêu']) {
    const r = executeQueryOnFacts(ledger(), q, CLOCK);
    assert.equal(r.intent, 'monthly_spending', q);
    assert.match(r.summary, /3\.700\.000 ₫ \(30 khoản chi/, q);
    assert.deepEqual(r.rows.map((x) => x['Chi']), ['1.000.000 ₫', '1.200.000 ₫', '1.500.000 ₫'], q);
  }
  assert.match(executeQueryOnFacts(ledger(), 'chi ăn uống 3 tháng qua', CLOCK).summary, /Ăn uống .* là 1\.850\.000 ₫/);
});

test('B32: danh sách giao dịch bị cắt trang vẫn báo tổng của toàn bộ, tách chi, thu, chuyển', () => {
  const r = executeQueryOnFacts(ledger(), 'Liệt kê giao dịch từ 01/10/2026 đến 25/12/2026', CLOCK);
  assert.equal(r.intent, 'search_transactions');
  assert.match(r.summary, /Có 32 giao dịch .*chi 3\.700\.000 ₫, thu 15\.000\.000 ₫, chuyển giữa các tài khoản 5\.000\.000 ₫/);
  assert.equal(r.rows.length, 15);
});

test('câu hỏi một tháng, một tuần và mục tiêu tương lai không bị nhận nhầm là nhiều tháng', () => {
  for (const q of ['tháng này chi bao nhiêu', 'tháng 11 chi bao nhiêu', 'tuần này chi bao nhiêu', 'so sánh chi tiêu tháng này với tháng trước', '3 tháng tới chi bao nhiêu', 'quỹ dự phòng 6 tháng chi tiêu là bao nhiêu']) {
    assert.notEqual(executeQueryOnFacts(ledger(), q, CLOCK).intent, 'monthly_spending', q);
  }
});

test('B36: bản tin tuần đọc đúng sổ và mức góp tính theo hạn của mục tiêu đang chạy', () => {
  const home = computeProactiveHomeSummary({ workspaceId: 'uat-b36', factsPayload: ledger(), clockIso: CLOCK });
  assert.equal(home.weeklyRecap.insufficientData, false);
  const goal = home.radarSignals.find((s) => s.modelId === 'goal_on_track')!;
  assert.match(goal.title, /Quỹ dự phòng/);
  assert.equal(goal.summary, 'Cần góp đều 2.000.000 ₫/tháng trong 4 tháng để kịp hạn 30/04/2027.');
});

test('B34: ngân sách dùng đúng tên danh mục trong sổ và báo khi sổ chưa có khoản chi nào', () => {
  assert.deepEqual(resolveBudgetCategory('ăn  uống', ledger()), { category: 'Ăn uống', used: true });
  assert.deepEqual(resolveBudgetCategory('cà phê', ledger()), { category: 'Cà phê', used: false });
  assert.deepEqual(resolveBudgetCategory('thú cưng', ledger()), { category: 'Thú cưng', used: false });
});

test('B37: ngày lương lấy từ câu trả lời của người dùng, không có thì không đoán ngày 5', () => {
  assert.equal(parsePayday(undefined), null);
  assert.equal(parsePayday('25'), 25);
  assert.equal(parsePayday(40), null);
  const none = computeProactiveBriefing(ledger(), CLOCK, { paydayOfMonth: null }), day28 = computeProactiveBriefing(ledger(), CLOCK, { paydayOfMonth: 28 });
  assert.ok(day28.safeToSpendVnd >= none.safeToSpendVnd, 'kỳ ngắn hơn không giữ lại nhiều hơn');
});

test('B19: CSV xuất ra không có khoản đã xóa và dòng đảo, bản JSON giữ đủ', async () => {
  const facts = ledger(), out = await exportWorkspaceDataBundle(null, 'uat-b19', facts);
  assert.equal(out.csvTransactions.split('\n').length, 1 + 32);
  assert.doesNotMatch(out.csvTransactions, /Đã xóa|Đảo/);
  assert.equal((out.jsonBundle.events as unknown[]).length, facts.events.length);
});

test('B31: bấm Dừng thì ngắt lời gọi model đang chạy, không gọi model dự phòng, và chỉ dừng được lượt của mình', async () => {
  const mine = beginAssistantTurn('user-a', 'turn-12345678');
  cancelAssistantTurn('user-b', 'turn-12345678');
  assert.equal(mine.signal!.aborted, false);
  let calls = 0;
  const fetcher = ((_url: string, init: RequestInit) => {
    calls++;
    return new Promise((_ok, reject) => init.signal!.addEventListener('abort', () => reject(init.signal!.reason)));
  }) as unknown as typeof fetch;
  const pending = withAiCallMeter(newAiCallMeter(mine.signal), () => postGeminiChat({ key: 'test', kind: 'chat', fetcher, attemptTimeoutMs: 20_000, deadline: Date.now() + 20_000, body: () => ({}) }));
  cancelAssistantTurn('user-a', 'turn-12345678');
  assert.equal(await pending, null);
  assert.equal(calls, 1);
  mine.end();
  // Dừng tới trước cả câu hỏi.
  cancelAssistantTurn('user-a', 'turn-87654321');
  assert.equal(beginAssistantTurn('user-a', 'turn-87654321').signal!.aborted, true);
});

test('B32: bộ trả lời nhanh cũng hiểu "ba tháng", không trả số của tháng này', async () => {
  const ask = async (question: string) => (await tryHandleLedgerQa({ workspaceId: 'uat-b32', clockIso: CLOCK, question, factsPayload: ledger() }))?.narrative ?? '';
  assert.match(await ask('Ba tháng gần đây mình chi bao nhiêu?'), /3\.700\.000 ₫/);
  assert.match(await ask('Mình chi bao nhiêu từ 01/11/2026 đến 25/12/2026?'), /2\.700\.000 ₫/);
  assert.match(await ask('Tháng này mình chi bao nhiêu?'), /1\.500\.000 ₫/);
});
