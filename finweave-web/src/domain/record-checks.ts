import type { Store } from './model';

const fold = (s: string): string =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const fmtVnd = (n: bigint | number): string =>
  `${new Intl.NumberFormat('vi-VN').format(typeof n === 'bigint' ? n : Math.round(n))} ₫`;

const fmtVnDate = (iso: string): string => {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
};

export function trigramSimilarity(a: string, b: string): number {
  const clean = (s: string) => `  ${fold(s).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  const ta = clean(a);
  const tb = clean(b);
  if (ta.length < 3 || tb.length < 3) return ta === tb ? 1 : 0;
  const setA = new Set<string>();
  for (let i = 0; i <= ta.length - 3; i++) setA.add(ta.slice(i, i + 3));
  let overlap = 0;
  const setB = new Set<string>();
  for (let i = 0; i <= tb.length - 3; i++) {
    const tri = tb.slice(i, i + 3);
    setB.add(tri);
    if (setA.has(tri)) overlap++;
  }
  const union = new Set([...setA, ...setB]).size;
  return union > 0 ? overlap / union : 0;
}

export function detectStoreDuplicateAndAnomaly(
  store: Store,
  input: { accountId: string; amountVnd: bigint; date: string; category: string; description: string; kind: 'income' | 'expense' },
): { duplicateWarning: string | null; anomalyWarning: string | null } {
  const targetMs = Date.parse(`${input.date}T00:00:00Z`) || 0;
  let duplicateWarning: string | null = null;
  const catAmts: bigint[] = [];
  let monthlyIncome = 0n;
  const ym = input.date.slice(0, 7);

  for (const e of store.events) {
    if (e.posting !== 'posted' || e.reversal) continue;
    const amt = BigInt(e.amount || '0');
    if (e.kind === 'income' && e.date.startsWith(ym)) monthlyIncome += amt;
    if (e.kind === 'expense' && e.category === input.category && amt > 0n) catAmts.push(amt);
    if (!duplicateWarning && e.account === input.accountId && amt === input.amountVnd && targetMs) {
      const evMs = Date.parse(`${e.date}T00:00:00Z`) || 0;
      if (Math.abs(Math.round((targetMs - evMs) / 86_400_000)) <= 1 && trigramSimilarity(input.description, e.description) >= 0.6) {
        duplicateWarning = `Có vẻ khoản này đã ghi lúc ${fmtVnDate(e.date)} (nguồn ${e.source}), vẫn ghi?`;
      }
    }
  }

  let anomalyWarning: string | null = null;
  if (input.kind === 'expense' && input.amountVnd > 0n) {
    catAmts.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const median = catAmts.length >= 3 ? catAmts[Math.floor(catAmts.length / 2)]! : 0n;
    if ((median > 0n && input.amountVnd > median * 5n) || (monthlyIncome > 0n && input.amountVnd > monthlyIncome / 2n)) {
      const alt = input.amountVnd >= 100_000n ? input.amountVnd / 100n : input.amountVnd;
      anomalyWarning = `Bạn chắc là ${fmtVnd(input.amountVnd)} chứ không phải ${fmtVnd(alt)}?`;
    }
  }
  return { duplicateWarning, anomalyWarning };
}
