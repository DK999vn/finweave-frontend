import React from 'react';
import { Bot, Shield, Gauge, AlertTriangle, Sparkles, CheckCircle2, Lock, Pause, Play, Ban } from 'lucide-react';
import { Badge, Button } from '../../src/components/ui';
import { MetricCard } from '../components/MetricCard';
import { AdminAiControlsPanel } from '../components/AdminControlsPanels';
import { label, time, StatusBadge } from '../labels';
import type { OpsState, OpsActionInput } from '../contracts';
import type { TelemetrySample } from '../telemetry';

interface AiEnginePageProps {
  state: OpsState;
  isBackendMode: boolean;
  telemetrySample?: TelemetrySample | null;
  openAction?: (action: Omit<OpsActionInput, 'reason'>) => void;
}

export function AiEnginePage({ state, isBackendMode, telemetrySample, openAction }: AiEnginePageProps) {
  const aiJobs = state.jobs.filter(j => ['agent', 'forecast'].includes(j.type));
  const succeededAi = aiJobs.filter(j => j.state === 'succeeded').length;
  const failedAi = aiJobs.filter(j => j.state === 'failed').length;
  const runningAi = aiJobs.filter(j => ['queued', 'running'].includes(j.state)).length;
  const isAiPaused = aiJobs.some(j => j.state === 'paused');

  // Real Prometheus metrics if available
  const realAiMetrics = telemetrySample?.jobs?.filter(j => ['agent', 'forecast'].includes(j.type));
  const totalRealAi = realAiMetrics ? realAiMetrics.reduce((sum, j) => sum + j.count, 0) : null;

  return (
    <div className="ai-engine-page stack">
      {/* SECTION 1: AI METRICS OVERVIEW & ENGINE KILL-SWITCH */}
      <section className="stack">
        <div className="section-title-row row between wrap">
          <div>
            <h2>AI Financial Engine · Giám sát & Điều hành</h2>
            <span className="meta muted">2-Tier Hybrid: Exact Math ($0) & Gemini 2.5 Flash Free Tier</span>
          </div>
          {openAction && !isBackendMode && (
            <div className="row">
              <Button
                variant={isAiPaused ? 'primary' : 'ghost'}
                onClick={() =>
                  openAction({
                    action: isAiPaused ? 'resume_ai' : 'pause_ai',
                    id: 'AI_ENGINE',
                    expectedVersion: state.version,
                  })
                }
              >
                {isAiPaused ? <Play size={16} /> : <Pause size={16} />}
                {isAiPaused ? 'Kích hoạt lại AI Engine' : 'Tạm dừng AI Engine'}
              </Button>
            </div>
          )}
          {isBackendMode && (
            <Badge tone="normal">Backend Ops chỉ mở Tắt nguồn &amp; Retry tác vụ (fw_ops.action_allowed)</Badge>
          )}
        </div>

        <div className="admin-metrics">
          <MetricCard
            label="Tổng tác vụ AI & Dự báo"
            value={totalRealAi ?? aiJobs.length}
            subtext={totalRealAi !== null ? 'Từ Prometheus /metrics' : 'agent & forecast worker'}
            icon={Bot}
          />
          <MetricCard
            label="Suy luận hoàn tất"
            value={succeededAi}
            subtext="Plan & Runway synthesized"
            icon={CheckCircle2}
            tone="healthy"
          />
          <MetricCard
            label="Đang xử lý / Hàng đợi"
            value={runningAi}
            subtext={isAiPaused ? 'Engine đang tạm dừng' : 'Asynchronous Queue'}
            icon={Sparkles}
            tone={isAiPaused ? 'warning' : 'normal'}
          />
          <MetricCard
            label="Lỗi suy luận / Hạn mức"
            value={failedAi}
            subtext={failedAi > 0 ? 'Cần kiểm tra hạn mức' : 'Hoạt động ổn định'}
            icon={AlertTriangle}
            tone={failedAi > 0 ? 'warning' : 'normal'}
          />
        </div>
      </section>

      {/* SECTION 2: MODEL ARMOR & SECURITY GATE */}
      <div className="admin-grid">
        <section className="card stack">
          <div className="row between">
            <h3>Hộp cát Model Armor (tool-gateway.ts)</h3>
            <Badge tone="healthy">BẢO VỆ 2 LỚP</Badge>
          </div>
          <p className="small muted">
            Chốt chặn an ninh cô lập AI: LLM chỉ có quyền đọc allowlist metadata, không bao giờ được cấp quyền ghi trực tiếp vào sổ cái kế toán kép.
          </p>

          <ul className="admin-checklist small stack">
            <li className="row">
              <Lock size={16} className="text-success" />
              <span>
                <strong>Quyền ghi:</strong> Chỉ tạo bản nháp <code>draft_plans</code>, bắt buộc Human-in-the-Loop xác nhận.
              </span>
            </li>
            <li className="row">
              <Lock size={16} className="text-success" />
              <span>
                <strong>Quyền đọc:</strong> Giới hạn danh mục công cụ cho phép qua <code>tool-gateway.ts</code> (Fail-Closed).
              </span>
            </li>
            <li className="row">
              <Lock size={16} className="text-success" />
              <span>
                <strong>Bảo toàn số học:</strong> Bắt buộc thỏa mãn phương trình bất biến <code>exact.ts</code> (Số nguyên Cents).
              </span>
            </li>
          </ul>

          <div className="notice info small">
            <strong>Can thiệp từ chối Prompt Injection / Rò rỉ:</strong>{' '}
            {isBackendMode ? (
              <span>Chốt chặn bảo vệ hoạt động ở tầng Gateway API (Fail-Closed).</span>
            ) : (
              <span>
                <strong>0 vi phạm</strong> <Badge tone="healthy">Minh họa</Badge> (Đã ngăn chặn 12 truy vấn lệch phạm vi).
              </span>
            )}
          </div>
        </section>

        {/* SECTION 3: PROVIDER QUOTAS & COOLDOWN CONTROLS */}
        <section className="card stack">
          <div className="row between">
            <h3>Hạn mức nhà cung cấp (Quotas)</h3>
            <Badge tone="normal">Kiểm soát chi phí</Badge>
          </div>
          <p className="small muted">
            Giám sát mức tiêu thụ API token. Không cho phép tự ý tăng hạn ngạch tốn phí ngoài kế hoạch; hỗ trợ đặt thời gian chờ (cooldown).
          </p>

          {state.quotas.map(q => (
            <article className="admin-record stack" key={q.id}>
              <div className="row between">
                <strong>{q.name}</strong>
                <span>
                  {q.used} / {q.limit}
                </span>
              </div>
              <progress aria-label={q.name} value={q.used} max={q.limit || 1} />
              <div className="row between wrap">
                <p className="small muted">
                  Đặt lại: {time(q.resetAt)} · Hết chờ: {q.cooldownUntil ? time(q.cooldownUntil) : 'Bình thường'}
                </p>
                {openAction && !isBackendMode && (
                  <Button
                    variant="ghost"
                    onClick={() =>
                      openAction({
                        action: 'set_quota_cooldown',
                        id: q.id,
                        expectedVersion: state.version,
                      })
                    }
                  >
                    Đặt cooldown 15p
                  </Button>
                )}
              </div>
            </article>
          ))}
        </section>
      </div>

      {/* SECTION 4: AI JOB LISTING */}
      <section className="card stack">
        <h2>Nhật ký tác vụ AI gần đây</h2>
        {aiJobs.length === 0 ? (
          <p className="small muted">Chưa có tác vụ AI nào được kích hoạt.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <caption className="sr-only">Danh sách tác vụ AI</caption>
              <thead>
                <tr>
                  <th>Mã tác vụ</th>
                  <th>Loại</th>
                  <th>Trạng thái</th>
                  <th>Lần thử</th>
                  <th>Mã lỗi</th>
                  <th>Thời điểm yêu cầu</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {aiJobs.map(j => (
                  <tr key={j.id}>
                    <td>
                      <strong>{j.id}</strong>
                    </td>
                    <td>{label[j.type]}</td>
                    <td>
                      <StatusBadge value={j.state} />
                    </td>
                    <td>{j.attempts}</td>
                    <td>{j.errorCode ? label[j.errorCode] ?? j.errorCode : '—'}</td>
                    <td>{time(j.requestedAt)}</td>
                    <td>
                      {openAction && !isBackendMode && ['queued', 'running'].includes(j.state) ? (
                        <Button
                          variant="ghost"
                          onClick={() =>
                            openAction({
                              action: 'cancel_job',
                              id: j.id,
                              expectedVersion: j.version,
                            })
                          }
                        >
                          <Ban size={14} /> Hủy tác vụ
                        </Button>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="small muted">
          Tác vụ AI không hỗ trợ nút thử lại tự động để bảo toàn hạn mức Free Tier. Quản trị viên có thể hủy tác vụ bị kẹt nếu cần.
        </p>
      </section>
      <AdminAiControlsPanel />
    </div>
  );
}
