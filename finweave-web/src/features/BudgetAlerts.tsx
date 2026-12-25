// FR-PLAN-01 mục 3: cảnh báo 80% / 100% và dự báo ngày vượt trên trang Ngân sách tháng. Giao diện chỉ đủ dùng; tô ở M10.
import { useMemo } from 'react';
import { MoneyValue, useApp } from '../app/context';
import { budgetAlerts, budgetForecasts, budgetPayments, type BudgetRowLike } from '../domain/budget-alerts';
import { day, fmtDate } from '../domain/selectors';

export function BudgetAlerts({ rows, month }: { rows: readonly (BudgetRowLike & { ids: readonly string[] })[]; month: string }) {
  const { store } = useApp();
  const today = store ? day(store.clock) : '';
  const alerts = useMemo(() => budgetAlerts(rows), [rows]);
  const forecasts = useMemo(() => (store ? budgetForecasts(rows.map(r => ({ ...r, payments: budgetPayments(store.events, r.ids) })), today, month) : []), [rows, store, today, month]);
  if (!alerts.length && !forecasts.length) return null;
  return (
    <div className="stack" data-testid="budget-alerts" style={{ gap: 6 }}>
      {alerts.map(a => (
        <p key={'a-' + a.category} role="status" className={a.level === 100 ? 'notice error' : 'notice'} data-testid="budget-alert" data-level={a.level} data-category={a.category}>
          {a.category}: đã chi <MoneyValue value={a.spent.toString()} /> trên hạn mức <MoneyValue value={a.limit.toString()} /> ({a.level === 80 ? 'đã tới 80%' : a.over > 0n ? <>đã vượt <MoneyValue value={a.over.toString()} /></> : 'đã dùng hết hạn mức'}).
        </p>
      ))}
      {forecasts.map(f => (
        <p key={'f-' + f.category} role="status" className="notice" data-testid="budget-forecast" data-category={f.category} data-date={f.overrunDate}>
          {f.category}: với tốc độ này sẽ vượt hạn mức vào ngày {fmtDate(f.overrunDate)}.
        </p>
      ))}
    </div>
  );
}
