import { describe, expect, it } from 'vitest';
import { fixture } from '../src/domain/fixtures';
import { action } from '../src/app/actions';
import { applyCommand } from '../src/domain/commands';
import { CATEGORY_OPTIONS } from '../src/domain/tag-rules';
import { periodPreset, portfolioPerformance, snapshot } from '../src/domain/selectors';
import {
  buildWorkbookFromLedger,
  calcPmt,
  computeGoalRoadmapAndWorkbook,
  evaluateWorkbookFormulas,
  exportWorkbookToCsv,
} from '../src/domain/plan-aim-engine';
import { askAiAgent } from '../src/services/ai-agent';

describe('Plan & Aim Excel Workbook Engine + Frontend AI Agent', () => {
  it('evaluates 3 Excel sheets (Financial Goals, 5-Year Plan w/ PMT, What-If 4 Scenarios)', () => {
    const store = fixture();
    const wb = buildWorkbookFromLedger(store, store.clock, null);
    const ev = evaluateWorkbookFormulas(wb);

    expect(ev.goals.itemsWithDiff.length).toBeGreaterThanOrEqual(4);
    expect(ev.fiveYear.years).toHaveLength(5);
    expect(ev.whatIf.scenarios).toHaveLength(4);

    // Toggle an X commitment in What-If Scenario 1 and verify total Fixed Cost changes
    const s1Before = ev.whatIf.scenarios[0].fixedCost;
    wb.whatIfSheet.fixedItems[0].s1 = !wb.whatIfSheet.fixedItems[0].s1;
    const evAfter = evaluateWorkbookFormulas(wb);
    expect(evAfter.whatIf.scenarios[0].fixedCost).not.toBe(s1Before);

    // Verify exact Excel PMT formula
    const pmt = Math.abs(calcPmt(0.085 / 12, 120, 1_000_000_000));
    expect(Math.round(pmt)).toBeGreaterThan(12_000_000);
    expect(Math.round(pmt)).toBeLessThan(12_500_000);

    // CSV export starts with UTF-8 BOM and contains all 3 sheet sections
    const csv = exportWorkbookToCsv(wb, evAfter);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('FINANCIAL GOALS & ACTUAL');
    expect(csv).toContain('5-YEAR FINANCIAL PLAN');
    expect(csv).toContain('WHAT-IF 4 SCENARIOS');
  });

  it('computes Goal & Aim roadmap + custom 3-sheet workbook for house & car goals', () => {
    const store = fixture();
    const house = computeGoalRoadmapAndWorkbook(
      'Lập kế hoạch mua nhà 2 tỷ trong 5 năm',
      store,
      store.clock,
    );
    expect(house.roadmap.goalType).toBe('house');
    expect(house.roadmap.targetVnd).toBe(2_000_000_000);
    expect(house.roadmap.horizonMonths).toBe(60);
    expect(house.roadmap.milestones).toHaveLength(4);
    expect(house.evaluated.fiveYear.loans[0].principal).toBe(1_000_000_000);
    expect(house.evaluated.fiveYear.loans[0].monthlyPayment).toBeGreaterThan(15_000_000);

    const car = computeGoalRoadmapAndWorkbook(
      'Lương 35 triệu, mua xe 600 triệu trong 3 năm',
      store,
      store.clock,
    );
    expect(car.roadmap.goalType).toBe('car');
    expect(car.roadmap.targetVnd).toBe(600_000_000);
    expect(car.roadmap.monthlyIncomeActualVnd).toBe(35_000_000);
    expect(car.roadmap.horizonMonths).toBe(36);
  });

  it('orchestrates Guardrails, Text-to-SQL MoM coffee %, Goal Plan+Aim, and Function Calling', async () => {
    const store = {
      ...fixture(),
      clock: '2026-11-21T10:00:00+07:00',
      events: [
        ...fixture().events,
        {
          id: 'CF-OCT',
          version: 0,
          kind: 'expense' as const,
          account: 'bank',
          amount: '100000',
          date: '2026-10-12',
          description: 'Cà phê Highlands sáng',
          category: 'Ăn uống',
          posting: 'posted' as const,
          reconciliation: 'clear' as const,
          reference: '',
          source: 'manual',
          history: [],
        },
        {
          id: 'CF-NOV',
          version: 0,
          kind: 'expense' as const,
          account: 'bank',
          amount: '525000',
          date: '2026-11-10',
          description: 'Cà phê Phúc Long meetup',
          category: 'Ăn uống',
          posting: 'posted' as const,
          reconciliation: 'clear' as const,
          reference: '',
          source: 'manual',
          history: [],
        },
      ],
    };

    const blocked = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: 'WS-1',
      actorId: 'U-1',
      store,
      question: 'Nên đánh forex với đòn bẩy margin x10 không?',
    });
    expect(blocked.mode).toBe('guardrail_blocked');
    expect(blocked.guardrail?.code).toBe('RISKY_INVESTMENT_BLOCKED');

    const sqlRes = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: 'WS-1',
      actorId: 'U-1',
      store,
      question: 'Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?',
    });
    expect(sqlRes.mode).toBe('text_to_sql');
    expect(sqlRes.sqlResult?.intent).toBe('mom_compare');
    expect(sqlRes.conclusion).toMatch(/525\.000\s*₫/);
    expect(sqlRes.conclusion).toMatch(/tăng 50\.0%/);

    const goalRes = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: 'WS-1',
      actorId: 'U-1',
      store,
      question: 'Lập kế hoạch mua nhà 2 tỷ trong 5 năm',
    });
    expect(goalRes.mode).toBe('goal_planning');
    expect(goalRes.toolCalls[0].name).toBe('create_plan_and_aim');

    const fnRes = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: 'WS-1',
      actorId: 'U-1',
      store,
      question: 'Thêm giao dịch chi 65k uống cà phê hôm nay',
    });
    expect(fnRes.mode).toBe('tool_proposal');
    expect(fnRes.toolCalls[0].name).toBe('add_transaction');
    expect(fnRes.toolCalls[0].args.amountVnd).toBe(65_000);
  });

  it('computes portfolioPerformance (P&L + %) from live market & Net Cash Flow, and omits refund/fee in UC-06 event form', () => {
    const store = fixture();
    // Cost basis: 100 stocks bought at 4.000.000 đ (now worth 5.000.000 đ in F-COMPLETE) + gold cost missing
    store.holdings[0].cost = { amount: '4000000', date: '2026-10-01', quantity: '100', source: 'Giá vốn tự khai báo' };

    const snap = snapshot(store, periodPreset('month', store));
    // Dòng tiền ròng = Thu nhập (10.000.000) - Chi tiêu (900.000) = 9.100.000
    expect(BigInt(snap.income) - BigInt(snap.net)).toBe(9_100_000n);

    // Performance using holding synced quote (50k -> 5tr vs cost 4tr = +1tr, +25,0%)
    const perfOffline = portfolioPerformance(snap.holdings, null, snap.asof);
    expect(perfOffline.pnl).toBe('1000000');
    expect(perfOffline.pctFormatted).toBe('+25,0%');

    // Performance using /v2/market/live quote override (e.g. 60k -> 6tr vs cost 4tr = +2tr, +50,0%)
    const perfLive = portfolioPerformance(snap.holdings, {
      stocks: [{ catalogId: store.holdings[0].catalogId, symbol: 'DEMO-A', price: '60000', unit: 'share' }],
      gold: [],
    }, snap.asof);
    expect(perfLive.pnl).toBe('2000000');
    expect(perfLive.pctFormatted).toBe('+50,0%');

    // UC-06 action form omits Hoàn tiền & Phí, plus omits posting & reference inputs (defaults to posted)
    const eventSpec = action(store, 'event');
    const kindField = eventSpec.fields.find((f) => f.key === 'kind');
    const categoryField = eventSpec.fields.find((f) => f.key === 'category');
    expect(kindField?.options?.map((o) => o.value)).not.toContain('refund');
    expect(categoryField?.options?.map((o) => o.value)).toEqual(expect.arrayContaining([...CATEGORY_OPTIONS]));
    expect(eventSpec.data?.posting).toBe('posted');
    expect(eventSpec.fields.some((f) => f.key === 'fee')).toBe(false);
    expect(eventSpec.fields.some((f) => f.key === 'origin')).toBe(false);
    expect(eventSpec.fields.some((f) => f.key === 'posting')).toBe(false);
    expect(eventSpec.fields.some((f) => f.key === 'reference')).toBe(false);
  });

  it('accumulates investment cost basis, blocks archiving accounts with pending transactions, and routes web search queries safely', async () => {
    const store = fixture();
    store.holdings[0].cost = { amount: '4000000', date: '2026-10-01', quantity: store.holdings[0].quantity, source: 'Giá vốn tự khai báo' };

    const afterBuy = applyCommand(store, {
      kind: 'event',
      data: {
        kind: 'investment',
        account: 'bank',
        amount: '1500000',
        date: '2026-10-31',
        description: 'Mua thêm cổ phiếu liên kết',
        holding: store.holdings[0].id,
        quantity: '20',
        posting: 'posted',
      },
      version: store.version,
      key: 'TEST-INV-COST',
    });
    expect(afterBuy.holdings[0].quantity).toBe('120');
    expect(afterBuy.holdings[0].cost?.amount).toBe('5500000');
    expect(afterBuy.holdings[0].cost?.quantity).toBe('120');

    const withPending = applyCommand(store, {
      kind: 'event',
      data: {
        kind: 'expense',
        account: 'wallet',
        amount: '50000',
        date: '2026-10-31',
        description: 'Chi chờ xử lý',
        category: 'Khác',
        posting: 'pending',
      },
      version: store.version,
      key: 'TEST-PENDING',
    });
    expect(() =>
      applyCommand(withPending, {
        kind: 'accountArchive',
        data: { id: 'wallet', reason: 'Thử archive khi còn pending' },
        version: withPending.version,
        key: 'TEST-ARCHIVE-BLOCK',
      }),
    ).toThrow(/chờ xác nhận/);

    const webRes = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: 'WS-1',
      actorId: 'U-1',
      store,
      question: 'Lãi suất vay mua nhà các ngân hàng lớn hiện nay mới nhất là bao nhiêu?',
    });
    expect(webRes.mode).toBe('web_search');
    expect(webRes.citations).toEqual([]);
  });

  it('supports CRUD delete (deleteEvent, holdingArchive, monthlyBudget delete) and correct on transfer/investment', () => {
    const store = fixture();
    const snapBefore = snapshot(store, periodPreset('month', store));

    // Correct a posted transfer (DEMO-02 in F-COMPLETE: 2.000.000 bank -> wallet)
    const transfer = store.events.find((e) => e.kind === 'transfer' && e.posting === 'posted')!;
    const afterTransferEdit = applyCommand(store, {
      kind: 'correct',
      data: {
        id: transfer.id,
        amount: '1500000',
        description: 'Điều chỉnh chuyển tiền',
        reason: 'Sửa số tiền chuyển khoản',
      },
      version: store.version,
      key: 'TEST-CORRECT-TRANSFER',
    });
    const snapEdit = snapshot(afterTransferEdit, periodPreset('month', afterTransferEdit));
    // Bank got +500k back, wallet got -500k, total cash unchanged
    expect(snapEdit.cash).toBe(snapBefore.cash);
    expect(snapEdit.balances.find((b) => b.id === 'bank')?.balance).toBe('27000000');
    expect(snapEdit.balances.find((b) => b.id === 'wallet')?.balance).toBe('1250000');

    // Delete the corrected transfer -> reverses both legs back to initial - transfer
    const replacedTransfer = afterTransferEdit.events.find((e) => e.id.startsWith('REPLACE'))!;
    const afterTransferDelete = applyCommand(afterTransferEdit, {
      kind: 'deleteEvent',
      data: { id: replacedTransfer.id, reason: 'Xóa lệnh chuyển tiền nhầm' },
      version: afterTransferEdit.version,
      key: 'TEST-DELETE-TRANSFER',
    });
    const snapDeletedTransfer = snapshot(afterTransferDelete, periodPreset('month', afterTransferDelete));
    expect(snapDeletedTransfer.cash).toBe(snapBefore.cash);
    expect(snapDeletedTransfer.balances.find((b) => b.id === 'bank')?.balance).toBe('28500000');
    expect(snapDeletedTransfer.balances.find((b) => b.id === 'wallet')?.balance).toBe('-250000');

    // Create & delete linked investment -> restores cash AND holding quantity/cost
    store.holdings[0].cost = { amount: '4000000', date: '2026-10-01', quantity: store.holdings[0].quantity, source: 'Giá vốn tự khai báo' };
    const afterBuy = applyCommand(store, {
      kind: 'event',
      data: {
        kind: 'investment',
        account: 'bank',
        amount: '1000000',
        date: '2026-10-31',
        description: 'Mua thêm cổ phiếu TEST',
        holding: store.holdings[0].id,
        quantity: '20',
        posting: 'posted',
      },
      version: store.version,
      key: 'TEST-INV-BUY',
    });
    expect(afterBuy.holdings[0].quantity).toBe('120');
    const buyEvent = afterBuy.events.at(-1)!;
    const afterDeleteBuy = applyCommand(afterBuy, {
      kind: 'deleteEvent',
      data: { id: buyEvent.id, reason: 'Xóa giao dịch đầu tư nhập nhầm' },
      version: afterBuy.version,
      key: 'TEST-INV-DEL',
    });
    expect(afterDeleteBuy.holdings[0].quantity).toBe('100');
    expect(afterDeleteBuy.holdings[0].cost?.amount).toBe('4000000');
    expect(snapshot(afterDeleteBuy, periodPreset('month', afterDeleteBuy)).cash).toBe(snapBefore.cash);

    // Holding archive hides holding
    const afterArchiveHolding = applyCommand(afterDeleteBuy, {
      kind: 'holdingArchive',
      data: { id: afterDeleteBuy.holdings[0].id, reason: 'Ngừng theo dõi cổ phiếu' },
      version: afterDeleteBuy.version,
      key: 'TEST-HOLDING-ARC',
    });
    expect(afterArchiveHolding.holdings[0].archived).toBe(true);

    // Monthly budget save & delete
    const withBudget = applyCommand(store, {
      kind: 'monthlyBudget',
      data: {
        payload: JSON.stringify({
          month: '2026-10',
          accountIds: ['bank'],
          income: '10000000',
          reserve: '1000000',
          categories: [{ category: 'Ăn uống', amount: '3000000' }],
        }),
      },
      version: store.version,
      key: 'TEST-BUDGET-SAVE',
    });
    expect(withBudget.monthlyBudgets).toHaveLength(1);
    const afterDeleteBudget = applyCommand(withBudget, {
      kind: 'monthlyBudget',
      data: {
        payload: JSON.stringify({
          month: '2026-10',
          accountIds: ['bank'],
          income: '0',
          reserve: '0',
          categories: [{ category: '__DELETED__', amount: '0' }],
        }),
      },
      version: withBudget.version,
      key: 'TEST-BUDGET-DEL',
    });
    expect(afterDeleteBudget.monthlyBudgets).toHaveLength(0);
  });
});
