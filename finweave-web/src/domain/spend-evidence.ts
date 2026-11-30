// FR-DEMO-07 bước 2 (M04-T05): hỏi "tháng này tiêu ăn uống bao nhiêu?" → chip → đúng danh sách giao dịch đã cộng.
// Đọc danh mục và kỳ trong câu hỏi, đếm và cộng giao dịch theo đúng luật lọc của trang Giao dịch
// (kỳ [start, end), loại chi tiêu, đã ghi sổ, không phải bút toán đảo), để số trên chip khớp với danh sách mở ra.
import type { Store } from './model';
import { day } from './selectors';
import { foldVi } from './vi-text';

export interface SpendEvidence { category: string; start: string; end: string; periodLabel: string; count: number; total: bigint; href: string }

const pad = (n: number) => String(n).padStart(2, '0');
const monthStart = (y: number, m: number) => `${y}-${pad(m)}-01`;
const nextMonth = (y: number, m: number): [number, number] => (m === 12 ? [y + 1, 1] : [y, m + 1]);

/** Kỳ trong câu hỏi: "tháng này" (mặc định), "tháng trước", "tháng N". */
function periodOf(folded: string, today: string): { start: string; end: string; label: string } {
  let y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7)), label = 'tháng này';
  const explicit = /\bthang (\d{1,2})\b/.exec(folded);
  if (/\bthang truoc\b/.test(folded)) { if (m === 1) { y--; m = 12; } else m--; label = 'tháng trước'; }
  else if (explicit && Number(explicit[1]) >= 1 && Number(explicit[1]) <= 12) { m = Number(explicit[1]); label = 'tháng ' + m; }
  const [ny, nm] = nextMonth(y, m);
  return { start: monthStart(y, m), end: monthStart(ny, nm), label };
}

export function spendEvidence(store: Store, question: string): SpendEvidence | null {
  const folded = foldVi(question);
  if (!/\b(tieu|chi|xai|het)\b/.test(folded)) return null;
  // Danh mục có trong sổ, so không dấu; ưu tiên tên dài nhất khớp.
  const categories = [...new Set(store.events.filter(e => e.kind === 'expense').map(e => e.category))];
  const category = categories.filter(c => folded.includes(foldVi(c))).sort((a, b) => b.length - a.length)[0];
  if (!category) return null;
  const { start, end, label } = periodOf(folded, day(store.clock));
  const rows = store.events.filter(e => e.kind === 'expense' && e.category === category && e.posting === 'posted' && !e.reversal && e.date >= start && e.date < end);
  const total = rows.reduce((t, e) => t + BigInt(e.amount), 0n);
  const query = new URLSearchParams({ start, end, category, type: 'expense', posting: 'posted' });
  return { category, start, end, periodLabel: label, count: rows.length, total, href: '/transactions?' + query.toString() };
}
