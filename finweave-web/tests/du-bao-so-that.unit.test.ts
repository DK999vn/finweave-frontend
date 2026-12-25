// UAT 25/12/2026: dự báo 5 năm hiện "0%" và tự đầu tư 30% phần dư dù người dùng chưa chọn; cảnh báo ngân sách kéo dài
// tiền nhà trả một lần thành "sẽ vượt"; "Điểm đáng chú ý" luôn nói Ăn uống.
import { describe, expect, it } from 'vitest';
import { computeStoreForecastRadar } from '../src/domain/ai-forecasting';
import { budgetAlerts, budgetForecasts, budgetPayments } from '../src/domain/budget-alerts';
import { fixture } from '../src/domain/fixtures';
import { DEFAULT_FORECAST, forecastBaseline, simulateForecast, solvencyTone } from '../src/domain/forecast';
import { snapshot, periodPreset } from '../src/domain/selectors';
import { topSpending } from '../src/domain/top-spending';
import { event, uatNumbers as n, uatStore } from './so-that.fixture';

describe('mức nền của dự báo', () => {
  it('các tháng trước chưa ghi thu thì dùng tháng này và nói rõ', () => {
    const b = forecastBaseline(uatStore());
    expect(b).toMatchObject({ basis: 'current', months: 1, complete: false, income: n.income });
    expect(b.expense).toBe(4_040_000); // 3.500.000 + 140.000 + 400.000, chưa trừ hoàn tiền
  });
  it('tháng trống không kéo trung bình xuống', () => {
    const s = uatStore();
    s.events.push(event('luong-10', { kind: 'income', amount: '9000000', account: 'bank', date: '2026-10-05', category: 'Lương' }));
    s.events = s.events.filter((e) => e.id !== 'nov');
    const b = forecastBaseline(s);
    expect(b).toMatchObject({ basis: 'history', months: 1, complete: true, income: 9_000_000, expense: 300_000 });
  });
  it('sổ chưa có thu nhập ở tháng nào: thu bằng 0 và báo thiếu, không điền số', () => {
    const s = uatStore();
    s.events = s.events.filter((e) => e.kind !== 'income');
    expect(forecastBaseline(s)).toMatchObject({ basis: 'no-income', income: 0 });
    expect(forecastBaseline(fixture('F-EMPTY'))).toMatchObject({ basis: 'no-income', income: 0, expense: 0 });
  });
});

describe('mô phỏng', () => {
  it('sổ thu nhiều hơn chi thì không ra 0%, và không tự mua cổ phiếu hay vàng', () => {
    const s = { ...uatStore(), goals: [] };
    const r = simulateForecast(s, DEFAULT_FORECAST, undefined, 60);
    expect(r.solvency).toBeGreaterThan(90);
    expect(r.central.reduce((sum, f) => sum + f.invested, 0)).toBe(0);
  });
  it('tỷ lệ thấp không được tô màu tốt', () => {
    expect([0, 49, 50, 79, 80, 100].map(solvencyTone)).toEqual(['low', 'low', 'medium', 'medium', 'good', 'good']);
  });
  it('dự báo của trợ lý không bịa lương 25 triệu và mức chi 3 triệu', () => {
    const r = computeStoreForecastRadar({ ...fixture('F-EMPTY'), clock: '2026-12-25T10:00:00+07:00' });
    expect(r.cashflowForecast).toMatchObject({ monthlyIncomeVnd: 0, monthlyBurnVnd: 0 });
    expect(r.cashflowForecast.points.map((p) => p.p90Vnd)).toEqual(Array(r.cashflowForecast.points.length).fill(0));
  });
});

describe('cảnh báo ngân sách', () => {
  const pay = (...days: [number, string][]) => days.map(([d, amount]) => ({ date: `2026-12-${String(d).padStart(2, '0')}`, amount }));
  const at = (limit: string, payments: { date: string; amount: string }[], today = '2026-12-15') =>
    budgetForecasts([{ category: 'X', limit, spent: String(payments.reduce((a, p) => a + Number(p.amount), 0)), payments }], today, '2026-12');

  it('tiền nhà trả một lần không bị kéo dài thành "sẽ vượt"', () => {
    expect(at('4000000', pay([2, '3500000']))).toEqual([]);
    expect(at('4000000', pay([2, '3500000'], [5, '20000'], [9, '20000']))).toEqual([]);
  });
  it('chi đều nhiều ngày thì vẫn dự báo ngày vượt', () => {
    expect(at('1000000', pay([2, '200000'], [6, '200000'], [10, '200000'], [14, '150000']))).toMatchObject([{ overrunDate: '2026-12-20' }]);
  });
  it('khoản lớn trả một lần chỉ tính một lần, phần chi đều vẫn theo tốc độ', () => {
    expect(at('4000000', pay([2, '3500000'], [4, '100000'], [8, '100000'], [13, '100000']))).toMatchObject([{ overrunDate: '2026-12-25' }]);
  });
  it('đúng bằng hạn mức thì "đã dùng hết", chưa phải "đã vượt"', () => {
    const row = (spent: string) => ({ category: 'Nhà ở', limit: '3500000', spent });
    expect(budgetAlerts([row('3500000')])).toMatchObject([{ level: 100, over: 0n }]);
    expect(budgetAlerts([row('3600000')])).toMatchObject([{ level: 100, over: 100000n }]);
  });
  it('lấy ngày và số tiền từng khoản từ sổ, khoản hoàn tiền là số âm', () => {
    expect(budgetPayments(uatStore().events, ['ao', 'ao-hoan'])).toEqual([{ date: '2026-12-10', amount: '400000' }, { date: '2026-12-11', amount: '-150000' }]);
  });
});

describe('điểm đáng chú ý', () => {
  it('nói đúng nhóm chi lớn nhất và số tiền của nhóm đó', () => {
    const s = uatStore();
    expect(topSpending(snapshot(s, periodPreset('month', s)).cats)).toEqual({ names: ['Nhà ở'], net: '3500000' });
    expect(topSpending([])).toBeNull();
  });
});
