import type { AnalyticsChartPayload } from '../domain/ai-analytics';

const fmtVnd = (n: number, masked: boolean) =>
  masked ? '•••••• ₫' : `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} ₫`;

export function ChatAnalyticsCard({
  chart,
  masked,
}: {
  chart?: AnalyticsChartPayload;
  masked: boolean;
}) {
  if (!chart) return null;
  const maxVal = Math.max(1, ...chart.series.map((s) => Math.max(s.amountVnd, s.previousAmountVnd ?? 0)));

  return (
    <section className="card stack" data-ai-generated="true" style={{ padding: 12, gap: 10 }}>
      <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <strong>{chart.title}</strong>
        <span className="badge">Phân tích AI · {chart.deltaPctText ?? '0%'}</span>
      </div>
      <div className="row between small muted">
        <span>Tổng {chart.periodLabel}: <strong>{fmtVnd(chart.totalVnd, masked)}</strong></span>
        {chart.previousPeriodLabel && chart.previousTotalVnd !== undefined && (
          <span>{chart.previousPeriodLabel}: {fmtVnd(chart.previousTotalVnd, masked)}</span>
        )}
      </div>
      {chart.series.length > 0 && (
        <div className="stack" style={{ gap: 6 }} aria-label={`Biểu đồ ${chart.title}`}>
          {chart.series.map((pt) => {
            const w = Math.max(4, Math.round((pt.amountVnd / maxVal) * 100));
            return (
              <div key={pt.label} className="stack" style={{ gap: 2 }}>
                <div className="row between small">
                  <span>{pt.label}</span>
                  <span>
                    {fmtVnd(pt.amountVnd, masked)} ({pt.sharePctText ?? '—'} · {pt.deltaPctText ?? '—'})
                  </span>
                </div>
                <div style={{ height: 8, background: 'var(--bg-muted, #e5e7eb)', borderRadius: 4, overflow: 'hidden' }}>
                  <div style={{ width: `${w}%`, height: '100%', background: 'var(--accent, #2563eb)' }} />
                </div>
              </div>
            );
          })}
        </div>
      )}
      {chart.assumptionNote && <p className="small muted">{chart.assumptionNote}</p>}
      <details>
        <summary className="small">Bảng số liệu thay thế (hỗ trợ trình đọc màn hình)</summary>
        <div style={{ overflowX: 'auto', marginTop: 6 }}>
          <table className="table" style={{ width: '100%', fontSize: 13 }}>
            <thead>
              <tr>
                {chart.tableHeaders.map((h) => (
                  <th key={h} style={{ textAlign: 'left', padding: '4px 6px' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {chart.tableRows.map((row, idx) => (
                <tr key={idx}>
                  {row.map((cell, ci) => (
                    <td key={ci} style={{ padding: '4px 6px' }}>
                      {masked && cell.includes('₫') ? '•••••• ₫' : cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}
