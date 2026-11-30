// FR-DASH-01: hàm thuần packages/domain so với oracle độc lập và các tính chất ở behavior.md §5.1.
import { describe, expect, it } from 'vitest';
import { computeSafeToSpend, floorDiv, type SafeToSpendInput } from '../../packages/domain/src/safe-to-spend.ts';

type Plain = {
  today: string; nextIncomeDate: string | null; balances: number[]; debt: number;
  obligations: { amount: number; due: string }[]; S: number; G: number; E: number; spent: number;
};

// Oracle: cách tính độc lập, đọc thẳng công thức F4 bằng Number và đếm từng ngày của kỳ H.
function oracle(p: Plain) {
  const days: string[] = [];
  for (const d = new Date(p.today + 'T00:00:00Z'); ; d.setUTCDate(d.getUTCDate() + 1)) {
    const iso = d.toISOString().slice(0, 10);
    if (p.nextIncomeDate ? iso >= p.nextIncomeDate : days.length >= 30) break;
    days.push(iso);
  }
  const inPeriod = new Set(days);
  const B = p.balances.reduce((a, b) => a + b, 0) - p.debt;
  const O = p.obligations.filter(o => inPeriod.has(o.due)).reduce((a, o) => a + o.amount, 0);
  const tier1 = B - O;
  const sts = tier1 - p.S - p.G;
  return {
    // Chia đều từ đầu ngày, khoản chi hôm nay trừ thẳng (glossary §3, làm rõ ở M04-T04).
    daysLeft: days.length, tier1, sts, today: Math.floor((sts + p.spent) / days.length) - p.spent, free: sts - p.E * days.length,
    tone: tier1 < 0 ? 'red' : sts < 0 ? 'yellow' : 'green',
  };
}

const toInput = (p: Plain): SafeToSpendInput => ({
  today: p.today, nextIncomeDate: p.nextIncomeDate, spendableBalances: p.balances.map(BigInt), creditCardDebt: BigInt(p.debt),
  obligations: p.obligations.map(o => ({ amount: BigInt(o.amount), due: o.due })), sinkingUnfunded: BigInt(p.S), goalUnfunded: BigInt(p.G),
  essentialPerDay: BigInt(p.E), spentToday: BigInt(p.spent),
});

// PRNG có hạt giống cố định để bộ dữ liệu tổng hợp lặp lại được.
function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const shift = (date: string, n: number) => new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

function dataset(seed: number): Plain {
  const r = mulberry32(seed);
  const int = (min: number, max: number) => min + Math.floor(r() * (max - min + 1));
  const today = shift('2026-01-01', int(0, 364));
  return {
    today,
    nextIncomeDate: r() < 0.3 ? null : shift(today, int(1, 35)),
    balances: Array.from({ length: int(1, 5) }, () => int(-2_000_000, 50_000_000)),
    debt: r() < 0.5 ? 0 : int(0, 10_000_000),
    obligations: Array.from({ length: int(0, 6) }, () => ({ amount: int(0, 8_000_000), due: shift(today, int(-5, 40)) })),
    S: int(0, 5_000_000), G: int(0, 5_000_000), E: int(0, 300_000), spent: r() < 0.4 ? 0 : int(0, 800_000),
  };
}

describe('FR-DASH-01 Tiêu được hôm nay: hàm thuần packages/domain', () => {
  it('FR-DASH-01 trùng tới đồng với oracle trên 100 bộ dữ liệu tổng hợp', () => {
    const tones = new Set<string>();
    for (let seed = 1; seed <= 100; seed++) {
      const p = dataset(seed), want = oracle(p), got = computeSafeToSpend(toInput(p));
      const label = 'bộ dữ liệu ' + seed;
      expect(got.daysLeft, label).toBe(want.daysLeft);
      expect(got.tier1AfterBills, label).toBe(BigInt(want.tier1));
      expect(got.safeToSpend, label).toBe(BigInt(want.sts));
      expect(got.safeToSpendToday, label).toBe(BigInt(want.today));
      expect(got.tier3Free, label).toBe(BigInt(want.free));
      expect(got.tone, label).toBe(want.tone);
      tones.add(got.tone);
    }
    // Bộ dữ liệu phải phủ đủ ba màu, nếu không phép so sánh chưa đủ mạnh.
    expect([...tones].sort()).toEqual(['green', 'red', 'yellow']);
  });

  it('FR-DASH-01 ví dụ sinh viên ở behavior.md §5.1: còn 12 ngày, Tiêu được 1.741.000, Tiền rảnh 421.000', () => {
    const r = computeSafeToSpend({
      today: '2026-11-30', nextIncomeDate: '2026-12-12', spendableBalances: [4_200_000n], creditCardDebt: 0n,
      obligations: [{ amount: 1_500_000n, due: '2026-12-01' }, { amount: 100_000n, due: '2026-12-05' }, { amount: 59_000n, due: '2026-12-10' }],
      sinkingUnfunded: 500_000n, goalUnfunded: 300_000n, essentialPerDay: 110_000n,
    });
    expect(r).toMatchObject({ daysLeft: 12, rolling: false, tier1AfterBills: 2_541_000n, safeToSpend: 1_741_000n, safeToSpendToday: 145_083n, essentialRemaining: 1_320_000n, tier3Free: 421_000n, tone: 'green', shortfall: 0n });
  });

  it('FR-DASH-01 chưa biết ngày nhận tiền thì dùng 30 ngày cuốn chiếu', () => {
    const r = computeSafeToSpend({ ...toInput(dataset(7)), today: '2026-11-30', nextIncomeDate: null });
    expect(r).toMatchObject({ rolling: true, daysLeft: 30, periodEnd: '2026-12-30' });
  });

  it('FR-DASH-01 kỳ H gồm hôm nay, không gồm ngày nhận tiền; ngày nhận tiền phải sau hôm nay', () => {
    const base = { today: '2026-11-30', nextIncomeDate: '2026-12-05', spendableBalances: [1_000_000n], creditCardDebt: 0n, sinkingUnfunded: 0n, goalUnfunded: 0n, essentialPerDay: 0n };
    const due = (d: string) => computeSafeToSpend({ ...base, obligations: [{ amount: 100_000n, due: d }] }).obligationsDue;
    expect([due('2026-11-29'), due('2026-11-30'), due('2026-12-04'), due('2026-12-05')]).toEqual([0n, 100_000n, 100_000n, 0n]);
    expect(() => computeSafeToSpend({ ...base, obligations: [], nextIncomeDate: '2026-11-30' })).toThrow('SAFE_TO_SPEND_NEXT_INCOME_NOT_AFTER_TODAY');
  });

  it('FR-DASH-01 số âm không chặn ở 0: đỏ khi thiếu tiền trả hóa đơn, vàng khi chỉ thiếu phần góp', () => {
    const base = { today: '2026-11-30', nextIncomeDate: '2026-12-10', creditCardDebt: 0n, sinkingUnfunded: 0n, essentialPerDay: 0n, obligations: [{ amount: 1_000_000n, due: '2026-12-01' }] };
    const red = computeSafeToSpend({ ...base, spendableBalances: [700_000n], goalUnfunded: 0n });
    expect(red).toMatchObject({ tone: 'red', tier1AfterBills: -300_000n, safeToSpend: -300_000n, safeToSpendToday: -30_000n, shortfall: 300_000n });
    const yellow = computeSafeToSpend({ ...base, spendableBalances: [1_200_000n], goalUnfunded: 500_000n });
    expect(yellow).toMatchObject({ tone: 'yellow', tier1AfterBills: 200_000n, safeToSpend: -300_000n, shortfall: 300_000n });
    expect(floorDiv(-1n, 3n)).toBe(-1n);
  });
});

describe('FR-DASH-01 tính chất phải giữ (behavior.md §5.1)', () => {
  const seeds = Array.from({ length: 100 }, (_, i) => i + 1);

  it('FR-DASH-01 tăng một hóa đơn trong kỳ thì Tiêu được không tăng', () => {
    for (const seed of seeds) {
      const p = dataset(seed), before = computeSafeToSpend(toInput(p));
      const after = computeSafeToSpend(toInput({ ...p, obligations: [...p.obligations, { amount: 250_000, due: p.today }] }));
      expect(after.safeToSpend).toBe(before.safeToSpend - 250_000n);
    }
  });

  it('FR-DASH-01 chuyển tiền giữa hai tài khoản chi tiêu được thì Tiêu được không đổi', () => {
    for (const seed of seeds) {
      const p = dataset(seed), balances = [...p.balances, 0];
      const before = computeSafeToSpend(toInput({ ...p, balances }));
      const after = computeSafeToSpend(toInput({ ...p, balances: [balances[0] - 777_000, ...balances.slice(1, -1), 777_000] }));
      expect(after.safeToSpend).toBe(before.safeToSpend);
    }
  });

  it('FR-DASH-01 góp X cho mục tiêu của kỳ: Tiêu được không đổi; góp vượt kế hoạch thì chỉ giảm phần vượt', () => {
    for (const seed of seeds) {
      const p = dataset(seed), before = computeSafeToSpend(toInput(p));
      for (const X of [0, Math.floor(p.G / 2), p.G, p.G + 123_000]) {
        const after = computeSafeToSpend(toInput({ ...p, balances: [p.balances[0] - X, ...p.balances.slice(1)], G: Math.max(0, p.G - X) }));
        expect(after.safeToSpend).toBe(before.safeToSpend - BigInt(Math.max(0, X - p.G)));
      }
    }
  });

  it('FR-DASH-01 ghi thêm một khoản chi hôm nay thì Tiêu được và Tiêu được hôm nay giảm đúng số đó', () => {
    for (const seed of seeds) {
      const p = dataset(seed), before = computeSafeToSpend(toInput(p));
      const after = computeSafeToSpend(toInput({ ...p, balances: [p.balances[0] - 45_000, ...p.balances.slice(1)], spent: p.spent + 45_000 }));
      expect(after.safeToSpend).toBe(before.safeToSpend - 45_000n);
      expect(after.tier3Free).toBe(before.tier3Free - 45_000n);
      expect(after.safeToSpendToday).toBe(before.safeToSpendToday - 45_000n);
    }
  });
});
