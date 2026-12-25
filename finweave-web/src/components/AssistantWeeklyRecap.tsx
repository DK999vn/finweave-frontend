import { AlertTriangle, CalendarClock, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import { computeProactiveBriefing } from '../domain/ai-briefing';
import type { Store } from '../domain/model';
import { paydayDay, readPayday } from '../services/payday';
import { Badge } from './ui';

const fmtVnd = (n: number) => `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} ₫`;

export function AssistantWeeklyRecap({
  store,
  masked,
  onPickPrompt,
}: {
  store: Store;
  masked: boolean;
  onPickPrompt: (prompt: string) => void;
}) {
  const briefing = computeProactiveBriefing(store, store.clock, {
    paydayOfMonth: paydayDay(readPayday()),
  });
  const delta = briefing.weeklyRecap.deltaPct;
  const maskMoney = (n: number) => (masked ? '•••••• ₫' : fmtVnd(n));

  return (
    <section className="card stack assistant-weekly-recap" aria-label="Bản tin tuần chủ động">
      <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
        <div className="row" style={{ gap: 8 }}>
          <Sparkles size={16} />
          <strong>Bản tin tuần chủ động</strong>
        </div>
        {!masked && delta !== null && (
          <Badge tone={delta > 10 ? 'warning' : 'positive'}>
            {delta >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
            <span style={{ marginLeft: 4 }}>
              {delta >= 0 ? `+${String(delta).replace('.', ',')}%` : `${String(delta).replace('.', ',')}%`} so với TB 4 tuần
            </span>
          </Badge>
        )}
      </div>

      <p className="small" style={{ margin: 0, lineHeight: 1.5 }}>
        {masked
          ? 'Chế độ ẩn số liệu đang bật. Bật hiển thị để xem chi tiết Bản tin tuần.'
          : briefing.weeklyRecap.summaryText}
      </p>

      <div className="row" style={{ gap: 16, flexWrap: 'wrap' }}>
        <span className="small">
          Chi tuần qua: <strong>{maskMoney(briefing.weeklyRecap.thisWeekExpenseVnd)}</strong>
        </span>
        <span className="small">
          Tiêu được kỳ tới: <strong>{maskMoney(briefing.safeToSpendVnd)}</strong>
        </span>
        <span className="small">
          Tiền rảnh: <strong>{maskMoney(briefing.freeMoneyVnd ?? briefing.safeToSpendVnd)}</strong>
        </span>
      </div>

      {!masked && (briefing.priceCreepAlerts.length > 0 || briefing.upcomingBills7d.length > 0) && (
        <div className="ai-briefing-alerts">
          {briefing.priceCreepAlerts.slice(0, 2).map((alert) => (
            <div key={alert.merchant + alert.latestDate} className="ai-alert-pill warn">
              <AlertTriangle size={14} />
              <span>
                Tăng phí ẩn: <strong>{alert.merchant}</strong> +{String(alert.increasePct).replace('.', ',')}% ({fmtVnd(alert.previousMedianVnd)} → {fmtVnd(alert.latestAmountVnd)})
              </span>
            </div>
          ))}
          {briefing.upcomingBills7d.slice(0, 2).map((bill) => (
            <div key={bill.id} className="ai-alert-pill info">
              <CalendarClock size={14} />
              <span>
                Sắp đến hạn ({bill.dueDate.split('-').reverse().join('/')}): <strong>{bill.merchant}</strong> ~{fmtVnd(bill.expectedAmountVnd)}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="btn small"
          disabled={masked}
          onClick={() => onPickPrompt('Hóa đơn nào sắp đến hạn và có khoản nào bị tăng phí ẩn không?')}
        >
          Kiểm tra hóa đơn &amp; phí ẩn
        </button>
        <button
          type="button"
          className="btn small"
          disabled={masked}
          onClick={() => onPickPrompt('Khoản chi lớn nhất tháng trước là gì?')}
        >
          Xem khoản chi lớn nhất
        </button>
      </div>
    </section>
  );
}
