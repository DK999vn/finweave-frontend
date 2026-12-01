import React, { useState } from 'react';
import { NavLink } from 'react-router';
import { Activity, Database, Workflow, ShieldAlert, Users, ExternalLink, Cpu, HardDrive, Clock, CheckCircle2, AlertTriangle, XCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { Button, Badge } from '../../src/components/ui';
import { MetricCard } from '../components/MetricCard';
import { SloMonitorPanel } from '../components/SloMonitorPanel';
import { DistributionBar } from '../components/DistributionBar';
import { Sparkline } from '../components/Sparkline';
import { label, time, StatusBadge, canRetry } from '../labels';
import { formatBytes, formatUptime, type DerivedSignals, type TelemetrySample } from '../telemetry';
import type { OpsState, OpsActionInput } from '../contracts';

interface OverviewPageProps {
  state: OpsState;
  sample: TelemetrySample | null;
  signals: DerivedSignals | null;
  telemetryState: 'ok' | 'unavailable' | 'loading';
  telemetryReason?: string;
  historyRps: number[];
  onRefreshTelemetry: () => void;
  openAction: (value: Omit<OpsActionInput, 'reason'>) => void;
}

export function OverviewPage({
  state,
  sample,
  signals,
  telemetryState,
  telemetryReason,
  historyRps,
  onRefreshTelemetry,
  openAction,
}: OverviewPageProps) {
  const [showRaw, setShowRaw] = useState(false);
  const grafanaUrl = import.meta.env.VITE_GRAFANA_DASHBOARD_URL?.trim();
  const isValidGrafanaUrl = grafanaUrl && /^https?:\/\//i.test(grafanaUrl);

  const latencySegments = signals
    ? [
        { label: '<100ms (Nhanh)', value: signals.latencyCounts.lt100ms, pct: signals.latencyPct.lt100ms, color: '#9a261f' },
        { label: '<1s (Bình thường)', value: signals.latencyCounts.lt1s, pct: signals.latencyPct.lt1s, color: '#d97706' },
        { label: '≥1s (Chậm)', value: signals.latencyCounts.ge1s, pct: signals.latencyPct.ge1s, color: '#dc2626' },
      ]
    : [];

  const statusSegments = signals
    ? [
        { label: 'Thành công (2xx/3xx)', value: signals.statusCounts.ok, pct: signals.totalRequests > 0 ? Math.round((signals.statusCounts.ok / signals.totalRequests) * 100) : 0, color: '#9a261f' },
        { label: 'Từ chối (4xx)', value: signals.statusCounts.denied, pct: signals.totalRequests > 0 ? Math.round((signals.statusCounts.denied / signals.totalRequests) * 100) : 0, color: '#eab308' },
        { label: 'Lỗi máy chủ (5xx)', value: signals.statusCounts.unavailable, pct: signals.totalRequests > 0 ? Math.round((signals.statusCounts.unavailable / signals.totalRequests) * 100) : 0, color: '#dc2626' },
      ]
    : [];

  return (
    <div className="overview-page stack">
      {/* Top Banner: Grafana External Link & Live Telemetry Controls */}
      <div className="telemetry-header-bar row between wrap">
        <div className="row">
          <Badge tone={telemetryState === 'ok' ? 'healthy' : 'warning'}>
            {sample?.synthetic ? 'Telemetry minh họa (Mock)' : telemetryState === 'ok' ? 'Live Telemetry (Fastify)' : 'Telemetry gián đoạn'}
          </Badge>
          <span className="small muted">
            {sample ? `Mẫu lúc: ${new Date(sample.at).toLocaleTimeString('vi-VN')}` : 'Chưa có mẫu'}
          </span>
        </div>
        <div className="row wrap">
          {isValidGrafanaUrl && (
            <a
              href={grafanaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-outline row"
              title="Mở bảng điều khiển Grafana Cloud bên ngoài"
            >
              <ExternalLink size={15} />
              <span>Mở Grafana Cloud</span>
            </a>
          )}
          <Button variant="ghost" onClick={onRefreshTelemetry} title="Cập nhật mẫu Prometheus mới nhất">
            Đo lại
          </Button>
        </div>
      </div>

      {telemetryState === 'unavailable' && (
        <div className="notice warning" role="alert">
          Không kết nối được endpoint `/metrics` ({telemetryReason ?? 'mạng hoặc máy chủ chưa sẵn sàng'}). Các ô viễn trắc hiển thị trạng thái "Không khả dụng".
        </div>
      )}

      {/* SECTION 1: GRAFANA GOLDEN SIGNALS HUD */}
      <section className="admin-hud-section stack" aria-label="Grafana Golden Signals HUD">
        <div className="section-title-row row between">
          <h2>Grafana Observability · Golden Signals</h2>
          <span className="meta muted">Exposition format OpenTelemetry & Prometheus</span>
        </div>

        <div className="admin-metrics">
          <MetricCard
            label="Tiến trình Fastify Core"
            value={telemetryState === 'ok' && sample?.up ? 'ONLINE' : 'OFFLINE'}
            subtext="Endpoint /health & /metrics"
            icon={Activity}
            tone={telemetryState === 'ok' && sample?.up ? 'healthy' : 'error'}
          />
          <MetricCard
            label="PostgreSQL 16 Lõi"
            value={telemetryState === 'ok' && sample?.dbHealthy ? 'HEALTHY' : 'UNHEALTHY'}
            subtext="fw_control.read_state()"
            icon={HardDrive}
            tone={telemetryState === 'ok' && sample?.dbHealthy ? 'healthy' : 'error'}
          />
          <MetricCard
            label="Thời gian chạy (Uptime)"
            value={telemetryState === 'ok' && sample ? formatUptime(sample.uptimeSec) : '—'}
            subtext="Process uptime"
            icon={Clock}
          />
          <MetricCard
            label="Bộ nhớ RSS tiến trình"
            value={telemetryState === 'ok' && sample ? formatBytes(sample.rssBytes) : '—'}
            subtext="Resident set size memory"
            icon={Cpu}
          />
        </div>

        {/* Traffic & Latency Panel */}
        <div className="admin-grid">
          <section className="card stack">
            <div className="row between">
              <h3>Phân bố độ trễ phản hồi</h3>
              {signals && <Sparkline data={historyRps} label="Lưu lượng RPS" />}
            </div>
            {signals ? (
              <DistributionBar
                title="Độ trễ xử lý (Latency Buckets)"
                segments={latencySegments}
                totalLabel={`${signals.totalRequests} lượt gọi`}
              />
            ) : (
              <p className="small muted">Chưa có số liệu độ trễ.</p>
            )}
          </section>

          <section className="card stack">
            <h3>Trạng thái phản hồi HTTP</h3>
            {signals ? (
              <DistributionBar
                title="Tỷ lệ trạng thái (Status Classes)"
                segments={statusSegments}
                totalLabel={`Tỷ lệ lỗi: ${signals.errorRatePct}%`}
              />
            ) : (
              <p className="small muted">Chưa có số liệu trạng thái HTTP.</p>
            )}
          </section>
        </div>

        {/* Collapsible Raw Prometheus Exposer */}
        {sample?.rawText && (
          <div className="raw-metrics-box">
            <button
              type="button"
              className="btn btn-ghost raw-toggle row"
              onClick={() => setShowRaw(!showRaw)}
              aria-expanded={showRaw}
            >
              <span>Xem dữ liệu Prometheus thô (/metrics)</span>
              {showRaw ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
            {showRaw && (
              <pre className="raw-metrics-pre small" tabIndex={0}>
                {sample.rawText.split('\n').slice(0, 100).join('\n')}
                {sample.rawText.split('\n').length > 100 ? '\n... (còn tiếp)' : ''}
              </pre>
            )}
          </div>
        )}
      </section>

      {/* SECTION 2: OPERATIONAL METRICS OVERVIEW */}
      <section className="stack" aria-label="Tổng quan vận hành">
        <div className="section-title-row row between">
          <h2>Tổng quan vận hành SaaS</h2>
          <span className="meta muted">Metadata kỹ thuật Zero-Trust</span>
        </div>

        <div className="admin-metrics">
          <MetricCard
            label="Nguồn đang bật"
            value={state.sources.filter(s => s.status === 'enabled').length}
            icon={Database}
          />
          <MetricCard
            label="Tác vụ chờ / đang chạy"
            value={state.jobs.filter(j => ['queued', 'running'].includes(j.state)).length}
            icon={Workflow}
          />
          <MetricCard
            label="Sự cố đang mở"
            value={state.incidents.filter(i => i.status === 'open').length}
            icon={ShieldAlert}
            tone={state.incidents.some(i => i.status === 'open') ? 'warning' : 'normal'}
          />
          <MetricCard
            label="Thiết bị đã biết"
            value={state.accounts.reduce((n, a) => n + a.devices.length, 0)}
            icon={Users}
          />
        </div>
      </section>

      {/* SECTION 3: SOURCES & CLIENT ECOSYSTEM */}
      <div className="admin-grid">
        <section className="card stack">
          <h2>Sức khỏe nguồn dữ liệu & Bộ đọc</h2>
          {state.sources.map(s => (
            <div className="list-row" key={s.id}>
              <div>
                <strong>{s.name}</strong>
                <p className="small muted">
                  {s.errorCode ?? 'Không ghi nhận lỗi'} · {s.parserVersion}
                </p>
              </div>
              <StatusBadge value={s.status} />
            </div>
          ))}
          <NavLink className="btn" to="/admin/sources">
            Mở quản lý nguồn
          </NavLink>
        </section>

        {/* Client Ecosystem (Compact Releases Widget) */}
        <section className="card stack">
          <h2>Hệ sinh thái Client & Bản dựng</h2>
          {state.releases.map(r => (
            <article className="admin-record stack" key={r.id}>
              <div className="row between">
                <h3>{r.versionName}</h3>
                <Badge tone="warning">
                  {r.testState === 'not_run' ? 'Chưa kiểm trên thiết bị' : r.testState === 'passed' ? 'Đã kiểm' : 'Kiểm tra thất bại'}
                </Badge>
              </div>
              <p className="small">{r.channel} · {r.compatibility}</p>
              {r.artifact ? (
                <>
                  <p className="small break">SHA-256 {r.artifact.sha256}</p>
                  <p className="small break">Danh tính ký {r.artifact.signingFingerprint}</p>
                  <a className="btn" href={r.artifact.url}>Tải APK đã công bố</a>
                </>
              ) : (
                <p className="notice info small">
                  Chưa có APK đã ký, mã kiểm tra tệp hoặc bằng chứng cài / cập nhật trên điện thoại thật.
                </p>
              )}
            </article>
          ))}
        </section>
      </div>

      {/* SECTION 4: FAILED JOBS NEEDING ACTION */}
      <section className="card stack">
        <h2>Tác vụ cần xử lý</h2>
        {state.jobs.filter(j => j.state === 'failed').length === 0 ? (
          <p className="small muted">Không có tác vụ nào bị lỗi.</p>
        ) : (
          state.jobs
            .filter(j => j.state === 'failed')
            .map(j => (
              <div className="list-row" key={j.id}>
                <div>
                  <strong>{j.id}</strong>
                  <p className="small muted">
                    {label[j.type]} · {j.errorCode ? label[j.errorCode] ?? j.errorCode : 'Lỗi chưa xác định'}
                  </p>
                </div>
                <Button
                  disabled={!canRetry(j, state.sources)}
                  onClick={() => openAction({ action: 'retry_job', id: j.id, expectedVersion: j.version })}
                >
                  Xem tác động thử lại
                </Button>
              </div>
            ))
        )}
      </section>
      <SloMonitorPanel />
    </div>
  );
}
