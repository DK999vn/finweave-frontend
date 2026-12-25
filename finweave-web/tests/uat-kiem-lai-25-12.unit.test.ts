// Lỗi R3–R5, R7 của lượt kiểm lại UAT 25/12/2026.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { eventSourceLabel, hiddenAccountName, holdingReasonLabel } from '../src/domain/event-view';
import { viPct } from '../src/domain/vi-text';
import { computeProactiveBriefing } from '../src/domain/ai-briefing';
import { fixture } from '../src/domain/fixtures';
import { buildWorkbookFromLedger, evaluateWorkbookFormulas } from '../src/domain/plan-aim-engine';

const source = (path: string) => readFileSync(path, 'utf8');

describe('Chữ cho người dùng', () => {
  it('R4: nguồn giao dịch và lý do đổi số lượng là tiếng Việt', () => {
    expect(['manual-owner', 'evidence', 'BIDV'].map(eventSourceLabel)).toEqual(['Bạn tự nhập', 'Nhập từ file', 'BIDV']);
    expect(['Owner declaration', 'Mua thêm'].map(holdingReasonLabel)).toEqual(['Bạn khai báo', 'Mua thêm']);
  });
  it('R4: chi tiết giao dịch và tài khoản không còn chữ kỹ thuật', () => {
    const detail = source('src/features/Details.tsx');
    for (const word of ['Chưa match', 'snapshot v', 'Phiên bản', '@v', "'Archived'", "'Active'", '>Archive<', '(1 chân)', '{e.source}</dd>']) expect(detail, word).not.toContain(word);
  });
  it('R5: khi ẩn số liệu, ô chọn tài khoản hiện số thứ tự thay cho mã dài', () => {
    expect(hiddenAccountName([{ id: '9f3c' }, { id: 'a71b' }], 'a71b')).toBe('Tài khoản 2');
    for (const file of ['src/components/MoneyInOut.tsx', 'src/features/Transactions.tsx']) expect(source(file)).not.toMatch(/'Tài khoản ?'\+a\.id/);
  });
  it('R7: phần trăm dùng dấu phẩy, ngày và tháng theo kiểu Việt Nam', () => {
    expect([67.2, 10, 0.5].map(viPct)).toEqual(['67,2%', '10%', '0,5%']);
    const spend = (id: string, date: string, amount: string) => ({ id, kind: 'expense', account: 'a', amount, date, description: 'Ăn trưa', category: 'Ăn uống', posting: 'posted', reconciliation: 'clear', source: 'manual-owner', version: 1, history: [] });
    const store = { accounts: [{ id: 'a', name: 'A', kind: 'bank', opening: '9000000', date: '2026-10-01', archived: false }], events: [spend('1', '2026-12-24', '328000'), spend('2', '2026-12-10', '2000000'), spend('3', '2026-12-03', '2000000')], budgets: [], goals: [], plans: [], holdings: [] };
    const text = computeProactiveBriefing(store, '2026-12-25T10:00:00+07:00').weeklyRecap.summaryText;
    expect(text).toMatch(/giảm \d+,\d%/);
    expect(text).not.toMatch(/\d\.\d%/);
    expect(source('src/features/MonthlyBudget.tsx')).not.toContain('#Tag tháng {month}:');
  });
});

describe('Bảng 5 năm', () => {
  it('R3: không có nợ thì không bịa tỷ lệ trả nợ; có nợ thì vẫn tính', () => {
    const store = fixture(), book = buildWorkbookFromLedger(store, store.clock, null);
    book.fiveYearSheet.loans = [];
    expect(evaluateWorkbookFormulas(book).fiveYear.years.map((y) => [y.liabilities, y.currentRatio])).toEqual(Array(5).fill([0, null]));
    book.fiveYearSheet.loans = [{ id: 'l', name: 'Vay mua xe', principal: 100_000_000, startYear: '2027', annualRate: 0.1, months: 60 }];
    expect(evaluateWorkbookFormulas(book).fiveYear.years[0].currentRatio).toEqual(expect.any(Number));
    expect(source('src/features/PlanAimSheet.tsx')).toContain("y.currentRatio === null ? 'Không có nợ'");
  });
});
