import { describe, expect, it } from 'vitest';
import { fixture } from '../src/domain/fixtures';
import { action } from '../src/app/actions';
import { applyCommand } from '../src/domain/commands';
import { periodPreset, portfolioPerformance, snapshot } from '../src/domain/selectors';
import {
  buildWorkbookFromLedger,
  calcPmt,
  computeGoalRoadmapAndWorkbook,
  evaluateWorkbookFormulas,
  exportWorkbookToCsv,
  syncWorkbookActualsFromLedger,
} from '../src/domain/plan-aim-engine';
import { matchingPlanCandidates } from '../src/domain/planning';
import { tagExpenseBreakdown } from '../src/domain/monthly-budget';
import { askAiAgent, buildOcrChatResponse, confirmAiToolCall, parseStepEditIntent } from '../src/services/ai-agent';
import { MockRepository } from '../src/mocks/repository';
import { CONTRACT_VERSION } from '../src/contracts/schemas';
import { commandOperation } from '../src/services/command-adapter';

describe('Plan & Aim Excel Workbook Engine + Frontend AI Agent', () => {
  it('evaluates 3 Excel sheets (Financial Goals, 5-Year Plan w/ PMT, What-If 4 Scenarios)', () => {
    const store = fixture();
    const wb = buildWorkbookFromLedger(store, store.clock, null);
    wb.whatIfSheet.fixedItems[0].annualCost = 18_000_000; // khoản người dùng tự điền; bảng mới dựng để 0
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
    expect(csv).toContain('MỤC TIÊU THÁNG NÀY');
    expect(csv).toContain('KẾ HOẠCH 5 NĂM');
    expect(csv).toContain('SO SÁNH 4 KỊCH BẢN');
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
    expect(sqlRes.conclusion).toMatch(/tăng 50,0%/); // glossary: số thập phân dùng dấu phẩy (S6, L-C4)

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
    // Danh mục đi theo loại giao dịch (UAT 25/12, B2): khoản chi không hiện danh mục thu và ngược lại.
    expect(categoryField?.optionsFor?.({ kind: 'expense' }).map((o) => o.value)).toEqual(expect.arrayContaining(['Ăn uống', 'Đi lại', 'Chưa phân loại']));
    expect(categoryField?.optionsFor?.({ kind: 'expense' }).map((o) => o.value)).not.toContain('Lương');
    expect(categoryField?.optionsFor?.({ kind: 'income' }).map((o) => o.value)).toEqual(expect.arrayContaining(['Lương', 'Thưởng']));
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

  it('GATE 1: supports multi-turn follow-up context and multi-tool composition in synthetic_mock', async () => {
    const store = fixture();
    const turn2 = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: 'WS-1',
      actorId: 'U-1',
      store,
      history: [
        { role: 'user', content: 'Hôm nay cổ phiếu Nvidia như thế nào?' },
        { role: 'assistant', content: 'Cổ phiếu NVIDIA ($NVDA) đang biến động theo nhóm AI bán dẫn.' },
      ],
      question: 'Vậy so với AMD hoặc với số tiền nhàn rỗi hiện tại của tôi thì sao?',
    });
    expect(turn2.mode).toBe('react_agent');
    expect(turn2.narrative).toMatch(/NVIDIA|\$NVDA/i);
    expect(turn2.toolsUsed).toContain('query_personal_ledger_sql');
    expect(turn2.toolsUsed).toContain('get_portfolio_and_live_market');
    expect((turn2.reasoningSteps ?? []).length).toBeGreaterThanOrEqual(2);

    const multi = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: 'WS-1',
      actorId: 'U-1',
      store,
      question: 'Tháng này tôi còn bao nhiêu tiền mặt trong Ví Tiền mặt và mua thêm 1 chỉ vàng PNJ hôm nay có đủ dự phòng không?',
    });
    expect(multi.mode).toBe('react_agent');
    expect(multi.toolsUsed).toEqual(expect.arrayContaining(['query_personal_ledger_sql', 'get_portfolio_and_live_market']));
  });

  it('GATE 2: supports #Tag SQL, transfer summary, and executes confirmed transfer & delete_budget proposals', async () => {
    const base = fixture();
    let store = {
      ...base,
      clock: '2026-11-24T10:00:00+07:00',
      events: [
        ...base.events,
        {
          id: 'TAG-1',
          version: 0,
          kind: 'expense' as const,
          account: 'bank',
          amount: '320000',
          date: '2026-11-12',
          description: '[#Siêu thị] FujiMart rau quả',
          category: 'Mua sắm',
          posting: 'posted' as const,
          reconciliation: 'clear' as const,
          reference: '',
          source: 'manual',
          history: [],
        },
        {
          id: 'XFER-OCT',
          version: 0,
          kind: 'transfer' as const,
          account: 'bank',
          to: 'cash',
          amount: '1200000',
          date: '2026-10-18',
          description: 'Rút về Tiền mặt',
          category: 'Chuyển tiền',
          posting: 'posted' as const,
          reconciliation: 'clear' as const,
          reference: '',
          source: 'manual',
          history: [],
        },
      ],
    };

    const tagRes = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: 'WS-1',
      actorId: 'U-1',
      store,
      question: 'Tháng này tiêu cho #Siêu thị bao nhiêu?',
    });
    expect(tagRes.mode).toBe('text_to_sql');
    expect(tagRes.conclusion).toMatch(/320\.000\s*₫/);

    const xferSql = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: 'WS-1',
      actorId: 'U-1',
      store,
      question: 'Tổng tiền chuyển sang Tiền mặt tháng 10?',
    });
    expect(xferSql.sqlResult?.intent).toBe('transfer_summary');
    expect(xferSql.conclusion).toMatch(/2\.200\.000\s*₫/);

    const xferProposal = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: 'WS-1',
      actorId: 'U-1',
      store,
      question: 'Tạo chuyển khoản 2 triệu từ Ngân hàng mẫu sang Tiền mặt',
    });
    expect(xferProposal.mode).toBe('tool_proposal');
    expect(xferProposal.toolCalls[0].args.kind).toBe('transfer');
    expect(xferProposal.toolCalls[0].args.amountVnd).toBe(2_000_000);

    await confirmAiToolCall({
      mode: 'synthetic_mock',
      workspaceId: 'WS-1',
      store,
      perform: async (cmd) => {
        store = applyCommand(store, cmd);
        return store;
      },
      proposal: xferProposal.toolCalls[0],
      editedArgs: xferProposal.toolCalls[0].args,
    });
    expect(store.events.some((e) => e.kind === 'transfer' && e.amount === '2000000' && e.to === 'cash')).toBe(true);

    // Execute delete_budget via AI Proposal + confirmAiToolCall
    store = applyCommand(store, {
      kind: 'monthlyBudget',
      data: {
        payload: JSON.stringify({
          month: '2026-11',
          accountIds: ['bank', 'cash'],
          income: '20000000',
          reserve: '4000000',
          categories: [{ category: 'Ăn uống', amount: '3500000' }],
        }),
      },
      version: store.version,
      key: 'GATE2-SEED-BUDGET',
    });
    expect(store.monthlyBudgets).toHaveLength(1);
    const delBudgetProp = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: 'WS-1',
      actorId: 'U-1',
      store,
      question: 'Xóa ngân sách tháng 11 giúp tôi',
    });
    expect(delBudgetProp.mode).toBe('tool_proposal');
    expect(delBudgetProp.toolCalls[0].name).toBe('delete_budget');
    await confirmAiToolCall({
      mode: 'synthetic_mock',
      workspaceId: 'WS-1',
      store,
      perform: async (cmd) => {
        store = applyCommand(store, cmd);
        return store;
      },
      proposal: delBudgetProp.toolCalls[0],
      editedArgs: delBudgetProp.toolCalls[0].args,
    });
    expect(store.monthlyBudgets).toHaveLength(0);
  });

  it('GATE 3: generates 4-step CoT and supports 2-way step recomputation (Step 3 goal + Step 2 SQL)', async () => {
    const store = fixture();

    // 1. Initial goal planning emits 4 reasoningSteps + extended_thinking meta
    const goalRes = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: 'WS-1',
      actorId: 'U-1',
      store,
      question: 'Lập kế hoạch mua nhà 2 tỷ trong 5 năm',
      clockIso: '2026-11-24T10:00:00Z',
    });
    expect(goalRes.mode).toBe('goal_planning');
    expect(goalRes.goalRoadmap?.horizonMonths).toBe(60);
    expect(goalRes.reasoningSteps).toHaveLength(4);
    expect(goalRes.thinkingMeta?.mode).toBe('extended_thinking');
    expect(goalRes.thinkingMeta?.budgetTokens).toBe(1024);

    // 2. Interactive UI button edit on Step 3 preserves base goal target (2 tỷ) & updates horizon/income
    const editedStep3 = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: 'WS-1',
      actorId: 'U-1',
      store,
      question: 'Lập kế hoạch mua nhà 2 tỷ trong 5 năm',
      clockIso: '2026-11-24T10:00:00Z',
      editStep: {
        baseTurnId: goalRes.turnId,
        stepNo: 3,
        instruction: 'Đổi thành 3 năm với thu nhập 50 triệu/tháng',
        baseQuestion: 'Lập kế hoạch mua nhà 2 tỷ trong 5 năm',
        priorSteps: goalRes.reasoningSteps,
      },
    });
    expect(editedStep3.mode).toBe('goal_planning');
    expect(editedStep3.thinkingMeta?.recomputedFromStep).toBe(3);
    expect(editedStep3.goalRoadmap?.horizonMonths).toBe(36);
    expect(editedStep3.goalRoadmap?.targetVnd).toBe(2_000_000_000);
    expect(editedStep3.goalRoadmap?.monthlyIncomeActualVnd).toBe(50_000_000);
    expect(editedStep3.reasoningSteps?.find((s) => s.stepNo === 3)?.status).toBe('edited');

    // 3. Natural language chat edit on Step 2 shifts SQL MoM comparison to 2026-10
    const parsed = parseStepEditIntent('Sửa bước 2 so sánh chi tiêu ăn uống tháng 10 thay vì tháng 11');
    expect(parsed).toEqual({ stepNo: 2, instruction: 'so sánh chi tiêu ăn uống tháng 10 thay vì tháng 11' });

    const editedStep2 = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: 'WS-1',
      actorId: 'U-1',
      store,
      question: 'Sửa bước 2 so sánh chi tiêu ăn uống tháng 10 thay vì tháng 11',
      clockIso: '2026-11-24T10:00:00Z',
      history: [
        { role: 'user', content: 'Tháng này mình tiêu bao nhiêu cho cà phê và tăng bao nhiêu phần trăm so với tháng trước?' },
      ],
    });
    expect(editedStep2.mode).toBe('text_to_sql');
    expect(editedStep2.thinkingMeta?.recomputedFromStep).toBe(2);
    expect(editedStep2.sqlResult?.intent).toBe('mom_compare');
    expect(editedStep2.sqlResult?.summary).toContain('2026-10');
  });

  it('GATE 4: reverse duplicate warning (UC-06 <-> OCR) & 4-step OCR chat response CoT', async () => {
    const sid = 'GATE4_SESSION';
    const repo = new MockRepository({
      sessionId: sid,
      subjectId: 'OWNER-DEMO',
      deviceId: 'DEVICE-DEMO',
      workspaceIds: ['W-DEMO'],
      role: 'owner',
      synthetic: true,
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    });
    const call = (op: any, input: any, mutation: any = null) =>
      repo.dispatch(op, { contractVersion: CONTRACT_VERSION, requestId: crypto.randomUUID(), workspaceId: 'W-DEMO', operationId: op, input, mutation }, sid);

    // 1. Seed a posted FujiMart OCR expense (106,500 đ on 2026-10-31 in bank)
    const v1 = repo.store.version;
    const seededOp = commandOperation(
      {
        kind: 'event',
        key: 'OCR-SEED',
        version: v1,
        data: { kind: 'expense', account: 'bank', amount: '106500', date: '2026-10-31', description: 'Siêu thị FujiMart (VnPay)', category: 'Ăn uống', posting: 'posted' },
      },
      repo.store,
    );
    const seedPreview = (await call('previewMutation', { operationId: seededOp.operation, input: seededOp.input, expectedWorkspaceVersion: v1, expectedObjectVersions: {} })).data;
    expect(seedPreview.warnings).toEqual([]);
    await call(seededOp.operation, seededOp.input, { idempotencyKey: 'OCR-SEED', expectedWorkspaceVersion: v1, expectedObjectVersions: {}, previewToken: seedPreview.previewToken });

    // 2. Manual UC-06 createEvent with same account + kind + amount within ±1 day warns about duplicate
    const v2 = repo.store.version;
    const manualSameDay = commandOperation(
      {
        kind: 'event',
        key: 'MANUAL-DUP',
        version: v2,
        data: { kind: 'expense', account: 'bank', amount: '106500', date: '2026-10-30', description: 'Nhập tay trùng FujiMart', category: 'Ăn uống', posting: 'posted' },
      },
      repo.store,
    );
    const dupPreview = (await call('previewMutation', { operationId: manualSameDay.operation, input: manualSameDay.input, expectedWorkspaceVersion: v2, expectedObjectVersions: {} })).data;
    expect(dupPreview.warnings.length).toBe(1);
    expect(dupPreview.warnings[0]).toContain('Có thể trùng: ngày 31/10/2026 bạn đã ghi "Siêu thị FujiMart (VnPay)"');

    // 3. Different amount or > 1 day apart produces no false-positive duplicate warning
    const farDay = commandOperation(
      {
        kind: 'event',
        key: 'MANUAL-FAR',
        version: v2,
        data: { kind: 'expense', account: 'bank', amount: '106500', date: '2026-10-28', description: 'Hóa đơn tuần trước', category: 'Ăn uống', posting: 'posted' },
      },
      repo.store,
    );
    const farPreview = (await call('previewMutation', { operationId: farDay.operation, input: farDay.input, expectedWorkspaceVersion: v2, expectedObjectVersions: {} })).data;
    expect(farPreview.warnings).toEqual([]);

    // 4. buildOcrChatResponse emits 4 reasoningSteps and highlights duplicate count
    const ocrAgent = buildOcrChatResponse({
      fileName: 'fujimart-sample.jpg',
      userPrompt: 'Đọc giúp tôi hóa đơn này',
      scan: {
        id: 'scan-1',
        accountId: 'bank',
        engine: 'Windows OCR + Gemini Vision',
        language: 'vi-VN',
        imageDigest: 'digest-1',
        rawText: 'FUJIMART\n106.500',
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
        rows: [
          { index: 0, amount: '106500', kind: 'expense', date: '2026-10-31', time: '', description: 'Siêu thị FujiMart', reference: '', bankAccount: '', bank: '', warnings: [] },
        ],
      },
      proposals: [
        {
          id: 'ocr-1',
          name: 'add_transaction',
          title: 'Giao dịch 1: -106.500 ₫ · Mua sắm',
          summary: 'Siêu thị FujiMart · Nghi trùng',
          requiresConfirmation: true,
          args: { accountId: 'bank', kind: 'expense', amountVnd: 106500, category: 'Mua sắm', description: 'Siêu thị FujiMart', date: '2026-10-31' },
          impactPreview: [
            { label: 'Số tiền đọc được', value: '106.500 ₫', tone: 'warning' },
            { label: 'Cảnh báo trùng', value: 'Nghi trùng giao dịch đã có (±1 ngày)', tone: 'risk' },
          ],
        },
      ],
    });
    expect(ocrAgent.reasoningSteps).toHaveLength(4);
    expect(ocrAgent.toolsUsed).toContain('scan_receipt_ocr');
    expect(ocrAgent.conclusion).toContain('1 giao dịch nghi trùng');
    expect(ocrAgent.narrative).toContain('Đọc giúp tôi hóa đơn này');
  });

  it('GATE 5: Auto-Match PlanItem (#5), Live-Sync PlanAimSheet actuals (#6) & #Tag breakdown (#9)', () => {
    let s = fixture();
    // 1. Add a future-dated plan starting after clock (2026-11-01), advance clock, then record matching expense inside window
    s = applyCommand(s, {
      kind: 'plan',
      key: 'GATE5-PLAN',
      version: s.version,
      data: {
        name: 'Tiền nhà tháng 11',
        kind: 'expense',
        amount: '3000000',
        account: 'bank',
        date: '2026-11-01',
        end: '2026-11-30',
        recurrence: 'monthly',
        day: '15',
        category: 'Nhà ở',
        reason: 'GATE 5 Auto-Match test',
      },
    });
    s = applyCommand(s, {
      kind: 'advance',
      key: 'GATE5-ADV',
      version: s.version,
      data: { date: '2026-11-30' },
    });
    s = applyCommand(s, {
      kind: 'event',
      key: 'GATE5-MATCH-EXP',
      version: s.version,
      data: {
        kind: 'expense',
        account: 'bank',
        amount: '3000000',
        date: '2026-11-05',
        category: 'Nhà ở',
        description: 'Thanh toán tiền nhà tháng 11',
        posting: 'posted',
      },
    });
    const planItem = s.plans.at(-1)!;
    const candidates = matchingPlanCandidates(s, planItem);
    expect(candidates.some((e) => e.account === 'bank' && e.kind === 'expense' && e.date === '2026-11-05')).toBe(true);

    // 2. Live-Sync Sheet 1 Actuals preserves user-edited goal while refreshing actual spending from ledger
    const baseWb = buildWorkbookFromLedger(s, s.clock, null);
    baseWb.goalsSheet.items = baseWb.goalsSheet.items.map((it) =>
      it.group === 'expense' && it.label === 'Nhà ở' ? { ...it, goal: 9_999_000 } : it,
    );
    s = applyCommand(s, {
      kind: 'event',
      key: 'GATE5-TAG-EXP',
      version: s.version,
      data: {
        kind: 'expense',
        account: 'bank',
        amount: '250000',
        date: '2026-11-06',
        category: 'Ăn uống',
        description: '[#Siêu thị] Mua đồ ăn FujiMart',
        posting: 'posted',
      },
    });
    const syncedWb = syncWorkbookActualsFromLedger(baseWb, s, s.clock);
    const updatedHousing = syncedWb.goalsSheet.items.find((it) => it.group === 'expense' && it.label === 'Nhà ở')!;
    const syncedDining = syncedWb.goalsSheet.items.find((it) => it.group === 'expense' && it.label === 'Ăn uống')!;
    expect(updatedHousing.goal).toBe(9_999_000);
    expect(updatedHousing.actual).toBe(3_000_000);
    expect(syncedDining.actual).toBe(250_000);

    // 3. #Tag expense breakdown (#9) aggregates posted expenses by #tag excluding soft-deleted rows
    const tags = tagExpenseBreakdown(s.events);
    expect(tags.find((t) => t.tag === 'Siêu thị')).toMatchObject({ tag: 'Siêu thị', amount: '250000', count: 1 });
  });
});
