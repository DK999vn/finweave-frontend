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

export interface RecordCheckResult {
  duplicateWarning: string | null;
  anomalyWarning: string | null;
  matchedEventId?: string;
}

export function detectDuplicateAndAnomaly(input: {
  factsPayload: any;
  accountId: string;
  amountVnd: bigint;
  date: string;
  category: string;
  description: string;
  kind: 'income' | 'expense';
}): RecordCheckResult {
  const events: any[] = Array.isArray(input.factsPayload?.events) ? input.factsPayload.events : [];
  const targetMs = Date.parse(`${input.date}T00:00:00Z`) || 0;
  let duplicateWarning: string | null = null;
  let matchedEventId: string | undefined;

  const categoryAmounts: bigint[] = [];
  let monthlyIncome = 0n;
  const curMonth = input.date.slice(0, 7);

  for (const raw of events) {
    const p = raw?.payload ?? raw;
    if (!p || p.posting !== 'posted' || p.reversalOf || p.kind === 'opening') continue;
    const evAmt = BigInt(String(p.amount?.value ?? p.amount ?? '0').replace(/[^\d]/g, '') || '0');
    const evDate = String(p.date || '').slice(0, 10);
    const evAcc = String(p.accountId ?? p.account ?? '');
    const evDesc = String(p.description ?? '');
    const evSrc = String(p.source ?? 'Sổ cái');

    if (p.kind === 'income' && evDate.startsWith(curMonth)) monthlyIncome += evAmt;
    if (p.kind === 'expense' && p.category === input.category && evAmt > 0n) categoryAmounts.push(evAmt);

    if (!duplicateWarning && evAcc === input.accountId && evAmt === input.amountVnd && targetMs) {
      const evMs = Date.parse(`${evDate}T00:00:00Z`) || 0;
      const dayDiff = Math.abs(Math.round((targetMs - evMs) / 86_400_000));
      const sim = trigramSimilarity(input.description, evDesc);
      if (dayDiff <= 1 && (sim >= 0.6 || evDesc.length <= 4)) {
        matchedEventId = String(raw?.id ?? p.id ?? '');
        duplicateWarning = `Có vẻ khoản này đã ghi lúc ${fmtVnDate(evDate)} (nguồn ${evSrc}, "${evDesc}"), vẫn ghi?`;
      }
    }
  }

  let anomalyWarning: string | null = null;
  if (input.kind === 'expense' && input.amountVnd > 0n) {
    categoryAmounts.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    const median = categoryAmounts.length >= 3 ? categoryAmounts[Math.floor(categoryAmounts.length / 2)]! : 0n;
    const overMedian = median > 0n && input.amountVnd > median * 5n;
    const overIncome = monthlyIncome > 0n && input.amountVnd > monthlyIncome / 2n;
    if (overMedian || overIncome) {
      const alt = input.amountVnd >= 100_000n ? input.amountVnd / 100n : input.amountVnd;
      anomalyWarning = `Bạn chắc là ${fmtVnd(input.amountVnd)} chứ không phải ${fmtVnd(alt)}? (Vượt ngưỡng bất thường so với ${overIncome ? '50% thu nhập tháng' : '5 lần trung vị danh mục'})`;
    }
  }

  return { duplicateWarning, anomalyWarning, matchedEventId };
}

export function buildSourceProvenance(input: {
  source: 'manual' | 'chat' | 'ocr' | `import:${string}` | `agent:${string}`;
  selfCorrected?: boolean;
}) {
  return {
    source: input.source,
    fieldConfidence: {
      amountVnd: input.selfCorrected ? 0.92 : 0.96,
      category: 0.85,
      date: 0.95,
      accountId: 0.9,
    },
  };
}
