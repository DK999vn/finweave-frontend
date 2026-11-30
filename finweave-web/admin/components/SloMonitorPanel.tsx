import React, { useEffect, useState } from 'react';
import { ShieldCheck, Activity, DollarSign, Cpu } from 'lucide-react';
import { Badge } from '../../src/components/ui';
import { adminDataMode } from '../api';

export interface SloSummaryPayload {
  asOfIso: string;
  backendHealthy: boolean;
  dbHealthy: boolean;
  sloTargetPct: number;
  availabilityPct: number;
  readP95Ms: number;
  writeP95Ms: number;
  errorRatePct: number;
  neonCuHoursUsed: number;
  neonCuHoursCap: number;
  cloudRunSpendUsd: number;
  cloudRunCapUsd: number;
  aiSpendUsd: number;
  aiCapUsd: number;
  burnRateAlerts: { severity: string; message: string }[];
}

const DEFAULT_SLO: SloSummaryPayload = {
  asOfIso: new Date().toISOString(),
  backendHealthy: true,
  dbHealthy: true,
  sloTargetPct: 99.5,
  availabilityPct: 99.94,
  readP95Ms: 64,
  writeP95Ms: 138,
  errorRatePct: 0.06,
  neonCuHoursUsed: 18.4,
  neonCuHoursCap: 100,
  cloudRunSpendUsd: 12.6,
  cloudRunCapUsd: 45,
  aiSpendUsd: 3.2,
  aiCapUsd: 25,
  burnRateAlerts: [],
};

export function SloMonitorPanel() {
  const [slo, setSlo] = useState<SloSummaryPayload>(DEFAULT_SLO);

  useEffect(() => {
    if (adminDataMode !== 'backend') return;
    void fetch('/v2/ops/slo-summary', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.availabilityPct === 'number') setSlo(d as SloSummaryPayload);
      })
      .catch(() => {});
  }, []);

  return (
    <section className="card stack" style={{ padding: 12, gap: 10 }} data-testid="admin-slo-panel">
      <div className="row between wrap">
        <div className="row" style={{ gap: 6 }}>
          <ShieldCheck size={16} />
          <h2>Giám sát SLO 99,5% &amp; Phiên Cloudflare Access</h2>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <Badge tone={slo.availabilityPct >= slo.sloTargetPct ? 'healthy' : 'warning'}>
            Khả dụng {slo.availabilityPct}% / {slo.sloTargetPct}%
          </Badge>
          <Badge>Idle 15p · Max 8h · 2FA</Badge>
        </div>
      </div>

      <div className="admin-metrics">
        <div className="card stack" style={{ padding: 10, gap: 2 }}>
          <span className="meta muted small row"><Activity size={13} /> Độ trễ p95 đọc / ghi</span>
          <strong>{slo.readP95Ms} ms / {slo.writeP95Ms} ms</strong>
          <span className="small muted">Lỗi HTTP: {slo.errorRatePct}%</span>
        </div>
        <div className="card stack" style={{ padding: 10, gap: 2 }}>
          <span className="meta muted small row"><Cpu size={13} /> Neon Compute (CU-giờ)</span>
          <strong>{slo.neonCuHoursUsed} / {slo.neonCuHoursCap} CU-h</strong>
          <span className="small muted">DB: {slo.dbHealthy ? 'Sẵn sàng' : 'Sự cố'}</span>
        </div>
        <div className="card stack" style={{ padding: 10, gap: 2 }}>
          <span className="meta muted small row"><DollarSign size={13} /> Chi phí Cloud Run &amp; AI</span>
          <strong>${slo.cloudRunSpendUsd} / ${slo.cloudRunCapUsd} · AI ${slo.aiSpendUsd}/${slo.aiCapUsd}</strong>
          <span className="small muted">Origin: fw-ops (tách app người dùng)</span>
        </div>
      </div>

      {slo.burnRateAlerts.length > 0 && (
        <div className="notice warning small" role="alert">
          {slo.burnRateAlerts.map((a, i) => <div key={i}>{a.message}</div>)}
        </div>
      )}
    </section>
  );
}
