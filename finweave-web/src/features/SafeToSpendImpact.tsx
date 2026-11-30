// FR-REC-03 mục 3, FR-DEMO-07 bước 1 (M04-T04): trong Tool Card ghi giao dịch, hiện "Tiêu được hôm nay: A → B"
// bằng đúng hàm của Tổng quan. Sau khi xác nhận, hiện con số hiện tại đọc lại từ sổ để thấy nó đã giảm.
import { useMemo, useRef } from 'react';
import { useApp } from '../app/context';
import { safeToSpendFor, safeToSpendImpact } from '../domain/safe-to-spend';
import { money } from '../domain/selectors';
import { paydayDay, readPayday } from '../services/payday';

export function SafeToSpendImpact({ args, executed, masked }: { args: Record<string, unknown>; executed?: boolean; masked?: boolean }) {
  const store = useApp()?.store; // Tool Card có thể nằm ngoài AppProvider (trang thiết kế): khi đó không hiện gì.
  const payday = paydayDay(readPayday());
  const shown = useRef<{ before: bigint; after: bigint } | null>(null);
  const preview = useMemo(() => {
    if (!store || executed) return null;
    const impact = safeToSpendImpact(store, {
      kind: String(args.kind ?? 'expense'), amountVnd: Number(args.amountVnd ?? 0),
      accountId: args.accountId ? String(args.accountId) : undefined, date: args.date ? String(args.date) : undefined,
      category: args.category ? String(args.category) : undefined,
    }, payday);
    return impact ? { before: impact.before.safeToSpendToday, after: impact.after.safeToSpendToday } : null;
  }, [store, executed, args.kind, args.amountVnd, args.accountId, args.date, args.category, payday]);
  // Giữ số lúc xem trước: sau khi ghi, sổ đã đổi nên tính lại sẽ không còn "trước".
  if (preview) shown.current = preview;
  const now = executed && store ? safeToSpendFor(store, payday).safeToSpendToday : null;
  if (!shown.current) return null;
  const show = (v: bigint) => (masked ? '•••••• ₫' : money(v.toString()));
  const { before, after } = shown.current;
  return (
    <div className="ai-metric-chip" data-testid="impact-safe-today" {...(masked ? {} : { 'data-before': before.toString(), 'data-after': after.toString() })}>
      <span>Tiêu được hôm nay</span>
      <strong>{show(before)} → {show(after)}</strong>
      {now !== null && (
        <span data-testid="impact-safe-today-now" {...(masked ? {} : { 'data-value': now.toString() })}>Hiện tại: {show(now)}</span>
      )}
    </div>
  );
}
