// FR-PLAN-02 mục 4: cảnh báo trước ngày trừ tiền khi tài khoản không đủ. Hiện trên Tổng quan và trang Kế hoạch.
import { useMemo } from 'react';
import { MoneyValue, useApp } from '../app/context';
import { upcomingChargeWarnings } from '../domain/charge-warnings';
import { day, fmtDate } from '../domain/selectors';

export function ChargeWarnings() {
  const { store } = useApp();
  const warnings = useMemo(() => (store ? upcomingChargeWarnings(store) : []), [store]);
  if (!store || !warnings.length) return null;
  const today = day(store.clock);
  return (
    <div className="stack" data-testid="charge-warnings" style={{ gap: 6 }}>
      {warnings.map(w => (
        <p key={w.planId + w.due} role="status" className="notice error" data-testid="charge-warning" data-plan={w.planId} data-due={w.due}>
          {w.due === today ? 'Hôm nay' : 'Ngày mai'} ({fmtDate(w.due)}) {w.name} trừ <MoneyValue value={w.amount.toString()} />, {w.accountName} chỉ còn <MoneyValue value={w.available.toString()} />.
        </p>
      ))}
    </div>
  );
}
