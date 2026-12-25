import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, Sparkles, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import type { Store } from '../domain/model';
import { computeProactiveBriefing, type ProactiveBriefingData } from '../domain/ai-briefing';
import { fmtVnd } from '../domain/plan-aim-engine';
import { dataMode } from '../services/api';
import { activeWorkspace } from '../services/real-transport';
import { paydayDay, readPayday } from '../services/payday';
import { Badge, Button } from './ui';
import { viPct } from '../domain/vi-text';

export function AiWorkspaceHud({
  store,
  masked,
  busy,
  onPickPrompt,
  onNavigate,
  onLoadMoMoDemo,
}: {
  store: Store;
  masked: boolean;
  busy: boolean;
  onPickPrompt: (prompt: string) => void;
  onNavigate: (path: string) => void;
  onLoadMoMoDemo?: () => void;
}) {
  const localBriefing = useMemo(() => computeProactiveBriefing(store, store.clock, { paydayOfMonth: paydayDay(readPayday()) }), [store]);
  const [remoteBriefing, setRemoteBriefing] = useState<ProactiveBriefingData | null>(null);

  useEffect(() => {
    if (dataMode !== 'backend') {
      setRemoteBriefing(null);
      return;
    }
    let cancelled = false;
    const base = (import.meta as any).env?.VITE_API_URL ?? '';
    const ws = activeWorkspace();
    const payday = paydayDay(readPayday());
    const query = new URLSearchParams({ ...(ws ? { workspaceId: ws } : {}), ...(payday ? { paydayOfMonth: String(payday) } : {}) });
    const qs = query.size ? `?${query}` : '';
    void fetch(`${base}/v2/ai/briefing${qs}`, {
      method: 'GET',
      credentials: 'include',
      signal: AbortSignal.timeout(4000),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.safeToSpendVnd === 'number') {
          setRemoteBriefing(data as ProactiveBriefingData);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [store.version]);

  const briefing = remoteBriefing ?? localBriefing;
  const maskMoney = (vnd: number) => (masked ? '•••••• ₫' : fmtVnd(vnd));
  const runwayLabel = briefing.runwayDays >= 999 ? 'Ổn định (>90 ngày)' : `~${briefing.runwayDays} ngày`;
  const delta = briefing.weeklyRecap.deltaPct;

  return (
    <div className="ai-workspace-top stack">
      <section className="ai-live-hud card" aria-label="Live Financial HUD">
        <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
          <div className="row" style={{ gap: 8 }}>
            <Wallet size={17} />
            <strong>Live Financial HUD</strong>
            <Badge tone={briefing.safeToSpendVnd > 0 ? 'positive' : 'warning'}>
              {store.scenario === 'F-MOMO-DEMO' ? 'Dữ liệu mẫu MoMo' : 'Dữ liệu thực tế'}
            </Badge>
          </div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {dataMode === 'synthetic_mock' && onLoadMoMoDemo && store.scenario !== 'F-MOMO-DEMO' && (
              <Button variant="primary" disabled={busy || masked} onClick={onLoadMoMoDemo}>
                <Sparkles size={14} />
                Nạp Demo MoMo (3 tháng)
              </Button>
            )}
            <Button variant="ghost" onClick={() => onNavigate('/home')}>
              Tổng quan
            </Button>
            <Button variant="ghost" onClick={() => onNavigate('/transactions')}>
              Giao dịch
            </Button>
            <Button variant="ghost" onClick={() => onNavigate('/plan')}>
              Kế hoạch
            </Button>
            <Button variant="ghost" onClick={() => onNavigate('/privacy-center')}>
              Quản trị &amp; Bảo mật
            </Button>
          </div>
        </div>

        <div className="ai-hud-grid">
          <div className="ai-hud-kpi highlight">
            <span className="meta muted">Tiêu được (An toàn để chi)</span>
            <strong>{maskMoney(briefing.safeToSpendVnd)}</strong>
            <small className="meta muted">
              {masked
                ? 'Đã ẩn chi tiết phân bổ'
                : `Sau trừ ${fmtVnd(briefing.upcomingBills30dTotalVnd)} hóa đơn & ${fmtVnd(briefing.monthlyGoalAllocationVnd)} mục tiêu`}
            </small>
          </div>
          <div className="ai-hud-kpi">
            <span className="meta muted">Số dư khả dụng</span>
            <strong>{maskMoney(briefing.availableCashVnd)}</strong>
            <small className="meta muted">{store.accounts.filter((a) => !a.archived).length} tài khoản hoạt động</small>
          </div>
          <div className="ai-hud-kpi">
            <span className="meta muted">Số ngày còn đủ chi</span>
            <strong>{masked ? '•••••• ngày' : runwayLabel}</strong>
            <small className="meta muted">
              {masked ? 'Đã ẩn tốc độ chi' : `Tốc độ chi: ${fmtVnd(briefing.weightedDailyBurnVnd)}/ngày`}
            </small>
          </div>
          <div className="ai-hud-kpi">
            <span className="meta muted">Hóa đơn 7 ngày tới</span>
            <strong>{maskMoney(briefing.upcomingBills7dTotalVnd)}</strong>
            <small className="meta muted">
              {masked
                ? '••••••'
                : briefing.upcomingBills7d.length > 0
                  ? `${briefing.upcomingBills7d.length} khoản (${briefing.upcomingBills7d[0].merchant})`
                  : 'Không có hóa đơn gấp'}
            </small>
          </div>
        </div>
      </section>

      <section className="ai-briefing-card card" aria-label="Tóm tắt chủ động và Bản tin tuần">
        <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
          <div className="row" style={{ gap: 8 }}>
            <Sparkles size={16} />
            <strong>AI Bản tin tuần &amp; Cảnh báo chủ động</strong>
          </div>
          {!masked && delta !== null && (
            <Badge tone={delta > 10 ? 'warning' : 'positive'}>
              {delta >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
              <span style={{ marginLeft: 4 }}>
                {delta >= 0 ? '+' : ''}{String(delta).replace('.', ',')}% so với TB 4 tuần
              </span>
            </Badge>
          )}
        </div>

        <p className="small" style={{ margin: '6px 0 0', lineHeight: 1.5 }}>
          {masked ? 'Chế độ ẩn tài chính đang bật. Bật hiển thị để xem chi tiết tóm tắt tuần.' : briefing.weeklyRecap.summaryText}
        </p>

        {!masked && (briefing.priceCreepAlerts.length > 0 || briefing.upcomingBills7d.length > 0 || briefing.budgetAlerts.length > 0) && (
          <div className="ai-briefing-alerts">
            {briefing.priceCreepAlerts.map((alert) => (
              <div key={alert.merchant + alert.latestDate} className="ai-alert-pill warn">
                <AlertTriangle size={14} />
                <span>
                  Tăng phí ẩn: <strong>{alert.merchant}</strong> +{viPct(alert.increasePct)} ({fmtVnd(alert.previousMedianVnd)} → {fmtVnd(alert.latestAmountVnd)})
                </span>
              </div>
            ))}
            {briefing.upcomingBills7d.map((bill) => (
              <div key={bill.id} className="ai-alert-pill info">
                <CalendarClock size={14} />
                <span>
                  Sắp đến hạn ({bill.dueDate.split('-').reverse().join('/')}): <strong>{bill.merchant}</strong> · {fmtVnd(bill.expectedAmountVnd)}
                </span>
              </div>
            ))}
            {briefing.budgetAlerts.map((b) => (
              <div key={b.category} className="ai-alert-pill warn">
                <AlertTriangle size={14} />
                <span>
                  Ngân sách <strong>{b.category}</strong> đã dùng {viPct(b.usedPct)} ({fmtVnd(b.spentVnd)} / {fmtVnd(b.allocatedVnd)})
                </span>
              </div>
            ))}
          </div>
        )}

        <div className="suggestions" style={{ marginTop: 8 }}>
          {briefing.suggestedPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={busy || masked}
              onClick={() => onPickPrompt(prompt)}
            >
              {masked ? 'Câu hỏi gợi ý (đã ẩn)' : prompt}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
