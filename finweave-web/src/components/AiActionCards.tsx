import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { fmtVnd } from '../domain/plan-aim-engine';
import { CATEGORY_OPTIONS } from '../domain/tag-rules';
import type { AiAgentResponse, ReasoningStep, ToolCallProposal } from '../services/ai-agent';
import { Badge, Button } from './ui';
import './ai-cards.css';

function maskMoneyInText(value: string): string {
  return value.replace(
    /\d[\d.,]*\s*(?:₫|vnd|đồng|dong|triệu|trieu|tỷ|ty|tr|đ|k)(?=$|[\s.,;:!?/)\]])/giu,
    '•••••• ₫',
  );
}

const THINKING_MODE_LABEL: Record<string, string> = {
  extended_thinking: 'Extended Thinking',
  interleaved_thinking: 'Interleaved Tools',
  xml_structured: 'XML Structured CoT',
  deterministic_cot: 'Structured CoT',
};

export function AiReasoningStepsAccordion({
  response,
  masked = false,
  busy = false,
  onEditStep,
}: {
  response: AiAgentResponse;
  masked?: boolean;
  busy?: boolean;
  onEditStep?: (stepNo: number, instruction: string) => void;
}) {
  const steps: ReasoningStep[] = response.reasoningSteps ?? [];
  const [open, setOpen] = useState(false);
  const [editingStep, setEditingStep] = useState<number | null>(null);
  const [instruction, setInstruction] = useState('');

  if (!steps.length) return null;

  const meta = response.thinkingMeta;
  const modeLabel = meta?.recomputedFromStep
    ? `Đã tính lại từ Bước ${meta.recomputedFromStep}`
    : THINKING_MODE_LABEL[meta?.mode ?? 'deterministic_cot'] ?? 'Structured CoT';

  const startEdit = (step: ReasoningStep) => {
    setEditingStep(step.stepNo);
    setInstruction(step.editableHint ?? '');
    if (!open) setOpen(true);
  };

  const submitEdit = (stepNo: number) => {
    const trimmed = instruction.trim();
    if (!trimmed || !onEditStep || busy || masked) return;
    onEditStep(stepNo, trimmed);
    setEditingStep(null);
  };

  return (
    <div className="ai-cot-card" aria-label="Quá trình suy luận AI">
      <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          className="ai-cot-toggle"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          <Sparkles size={14} />
          <span>Quá trình suy luận AI ({steps.length} bước)</span>
          {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </button>
        <Badge tone={meta?.recomputedFromStep ? 'warning' : ''}>{modeLabel}</Badge>
      </div>

      {open && (
        <div className="stack ai-cot-body" style={{ gap: 8 }}>
          {meta?.thoughtSummary && (
            <div className="ai-cot-thought-box">
              <span className="meta muted">Extended Thinking Summary:</span>
              <p className="small" style={{ margin: '4px 0 0', whiteSpace: 'pre-wrap' }}>
                {masked ? maskMoneyInText(meta.thoughtSummary) : meta.thoughtSummary}
              </p>
            </div>
          )}

          {steps.map((step) => {
            const thoughtText = masked ? maskMoneyInText(step.thought) : step.thought;
            const inputText = masked ? maskMoneyInText(step.inputSummary) : step.inputSummary;
            const outputText = masked ? maskMoneyInText(step.outputSummary) : step.outputSummary;
            return (
              <div
                key={step.stepNo}
                className={`ai-cot-step ${step.status === 'edited' ? 'edited' : ''}`}
              >
                <div className="row between" style={{ gap: 6, flexWrap: 'wrap' }}>
                  <strong>
                    Bước {step.stepNo} — {step.title}
                  </strong>
                  <div className="row" style={{ gap: 6 }}>
                    <Badge tone={step.status === 'edited' ? 'warning' : ''}>
                      {step.status === 'edited' ? 'Đã chỉnh sửa' : step.toolName || 'CoT'}
                    </Badge>
                    {onEditStep && (
                      <Button
                        variant="ghost"
                        disabled={masked || busy}
                        onClick={() => startEdit(step)}
                      >
                        <Wrench size={13} />
                        Chỉnh bước này
                      </Button>
                    )}
                  </div>
                </div>
                <p className="small" style={{ margin: '4px 0 2px' }}>
                  {thoughtText}
                </p>
                <div className="meta muted">
                  Đầu vào: {inputText} · Kết quả: {outputText}
                </div>

                {editingStep === step.stepNo && (
                  <div className="ai-cot-edit-form">
                    <input
                      type="text"
                      aria-label={`Chỉnh hướng dẫn bước ${step.stepNo}`}
                      value={instruction}
                      disabled={busy || masked}
                      onChange={(e) => setInstruction(e.target.value)}
                      placeholder="Nhập tham số hoặc chỉ dẫn mới cho bước này..."
                    />
                    <Button
                      variant="primary"
                      disabled={busy || masked || !instruction.trim()}
                      onClick={() => submitEdit(step.stepNo)}
                    >
                      Tính lại từ bước này
                    </Button>
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() => setEditingStep(null)}
                    >
                      Đóng
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function AiJourneyBar({
  activeStep,
  hasPlanProposal,
  onOpenSheet,
  onOpenPlanPrompt,
}: {
  activeStep: 1 | 2 | 3;
  hasPlanProposal?: boolean;
  onOpenSheet: () => void;
  onOpenPlanPrompt?: () => void;
}) {
  return (
    <div className="ai-journey-bar" aria-label="Quy trình AI đến Plan và Aim">
      <div className="ai-journey-steps">
        <span className={`ai-step-pill ${activeStep === 1 ? 'active' : 'done'}`}>
          <Bot size={14} />
          1. AI Hỏi đáp &amp; Text-to-SQL
        </span>
        <ArrowRight size={14} className="muted" />
        <button
          type="button"
          className={`ai-step-pill ${activeStep === 2 ? 'active' : hasPlanProposal ? 'done' : ''}`}
          onClick={onOpenPlanPrompt}
        >
          <Sparkles size={14} />
          2. AI Tạo Plan &amp; Aim
        </button>
        <ArrowRight size={14} className="muted" />
        <button
          type="button"
          className={`ai-step-pill ${activeStep === 3 ? 'active' : ''}`}
          onClick={onOpenSheet}
        >
          <FileSpreadsheet size={14} />
          3. Xem Bảng tính Plan &amp; Aim
        </button>
      </div>
      <Button onClick={onOpenSheet}>
        <FileSpreadsheet size={15} />
        Mở Bảng tính Plan &amp; Aim
      </Button>
    </div>
  );
}

export function AiPiiAndGuardrailBanner({
  response,
  onPickPrompt,
}: {
  response: AiAgentResponse;
  onPickPrompt: (prompt: string) => void;
}) {
  return (
    <>
      {response.piiRedaction.redactedCount > 0 && (
        <div className="ai-pii-strip">
          <Lock size={14} />
          <span>
            Bảo mật PII: Đã tự động ẩn danh <strong>{response.piiRedaction.redactedCount}</strong>{' '}
            thông tin nhạy cảm ({response.piiRedaction.redactedTypes.join(', ')}) trước khi xử lý mô hình AI.
          </span>
        </div>
      )}

      {response.mode === 'guardrail_blocked' && response.guardrail && (
        <div className="ai-guardrail-card" role="alert">
          <div className="ai-guardrail-head">
            <ShieldAlert size={18} />
            <span>{response.guardrail.title}</span>
            <Badge tone="warning">{response.guardrail.code}</Badge>
          </div>
          <p className="small" style={{ margin: 0 }}>
            {response.guardrail.message}
          </p>
          {response.guardrail.safeAlternatives && response.guardrail.safeAlternatives.length > 0 && (
            <div className="stack" style={{ gap: 6 }}>
              <span className="meta muted">Câu hỏi hợp lệ được khuyến nghị:</span>
              <div className="ai-quick-chips">
                {response.guardrail.safeAlternatives.map((alt) => (
                  <button
                    key={alt}
                    type="button"
                    className="ai-quick-chip"
                    onClick={() => onPickPrompt(alt)}
                  >
                    {alt}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

export function AiSqlResultCard({
  response,
  masked,
}: {
  response: AiAgentResponse;
  masked?: boolean;
}) {
  const [showSql, setShowSql] = useState(false);
  const sql = response.sqlResult;
  if (!sql) return null;

  return (
    <div className="ai-sql-card">
      <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="row" style={{ gap: 6 }}>
          <Database size={16} color="#0284c7" />
          <strong>Truy vấn dữ liệu có cấu trúc (Text-to-SQL)</strong>
        </div>
        <div className="row" style={{ gap: 6 }}>
          <Badge>{sql.intent}</Badge>
          <Badge tone="warning">
            <ShieldCheck size={12} /> Zero-Hallucination · {sql.executionMs}ms
          </Badge>
        </div>
      </div>

      {sql.metrics.length > 0 && (
        <div className="ai-metrics-row">
          {sql.metrics.map((m) => (
            <div key={m.label} className="ai-metric-chip">
              <span>{m.label}</span>
              <strong>{masked && m.value.includes('₫') ? '•••••• ₫' : m.value}</strong>
            </div>
          ))}
        </div>
      )}

      {sql.rows.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {sql.columns.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sql.rows.slice(0, 8).map((row, idx) => (
                <tr key={idx}>
                  {sql.columns.map((c) => {
                    const cell = String(row[c] ?? '');
                    return (
                      <td key={c}>
                        {masked && cell.includes('₫') ? '•••••• ₫' : cell}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div>
        <button
          type="button"
          className="table-btn"
          onClick={() => setShowSql((s) => !s)}
        >
          {showSql ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {showSql ? 'Ẩn câu lệnh PostgreSQL đã kiểm duyệt' : 'Xem câu lệnh SQL an toàn (chỉ đọc theo Workspace)'}
        </button>
        {showSql && (
          <pre className="ai-sql-pre" style={{ marginTop: 8 }}>
            {sql.sql}
          </pre>
        )}
      </div>
    </div>
  );
}

export function AiGoalRoadmapCard({
  response,
  masked,
  busy,
  executed,
  error,
  onCreatePlanAndAim,
  onOpenSheet,
}: {
  response: AiAgentResponse;
  masked?: boolean;
  busy?: boolean;
  executed?: boolean;
  error?: string;
  onCreatePlanAndAim: () => void;
  onOpenSheet: () => void;
}) {
  const r = response.goalRoadmap;
  if (!r) return null;
  const fmt = (v: number) => (masked ? '•••••• ₫' : fmtVnd(v));

  return (
    <div className="ai-roadmap-card">
      <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="row" style={{ gap: 8 }}>
          <Sparkles size={18} color="#0d9488" />
          <strong>{r.goalName}</strong>
        </div>
        <Badge tone={r.feasible ? '' : 'warning'}>
          {r.feasible ? 'Khả thi theo dòng tiền thực tế' : `Thiếu ${fmt(r.shortfallPerMonthVnd)}/tháng`}
        </Badge>
      </div>

      <div className="ai-metrics-row">
        <div className="ai-metric-chip">
          <span>Mục tiêu đích (Aim)</span>
          <strong>{fmt(r.targetVnd)}</strong>
        </div>
        <div className="ai-metric-chip">
          <span>Kỳ hạn / Đáo hạn</span>
          <strong>{r.horizonMonths} tháng ({r.dueDate})</strong>
        </div>
        <div className="ai-metric-chip">
          <span>Góp cần thiết/tháng (PMT)</span>
          <strong>{fmt(r.requiredMonthlySavingVnd)}</strong>
        </div>
        <div className="ai-metric-chip">
          <span>Thặng dư hiện tại/tháng</span>
          <strong>{fmt(r.actualMonthlySurplusVnd)}</strong>
        </div>
      </div>

      <div className="ai-milestone-grid">
        {r.milestones.map((m) => (
          <div key={m.targetPct} className="ai-milestone-item">
            <div className="meta muted">{m.label}</div>
            <strong>{fmt(m.cumulativeSavedVnd)}</strong>
            <div className="meta muted">Tháng {m.monthIndex} · {m.date}</div>
          </div>
        ))}
      </div>

      <ul className="small" style={{ margin: '2px 0 0 18px' }}>
        {r.assumptions.map((a, i) => (
          <li key={i}>{a}</li>
        ))}
        {r.recommendations.map((rec, i) => (
          <li key={`rec-${i}`}>
            <strong>Khuyến nghị:</strong> {rec}
          </li>
        ))}
      </ul>

      {error && (
        <div className="row small" style={{ color: '#c24139', gap: 6 }}>
          <AlertTriangle size={14} />
          <span>{error}</span>
        </div>
      )}

      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <Button variant="primary" disabled={busy || executed} onClick={onCreatePlanAndAim}>
          {executed ? <CheckCircle2 size={16} /> : <FileSpreadsheet size={16} />}
          {executed ? 'Đã tạo Plan & Aim và lưu Bảng tính' : busy ? 'Đang tạo Plan & Aim…' : 'Tạo Plan & Aim & Mở Bảng tính →'}
        </Button>
        {executed && (
          <Button onClick={onOpenSheet}>
            Xem Bảng tính Plan &amp; Aim <ArrowRight size={15} />
          </Button>
        )}
      </div>
    </div>
  );
}

export function AiToolCallCard({
  proposal,
  masked,
  busy,
  executed,
  error,
  onConfirm,
}: {
  proposal: ToolCallProposal;
  masked?: boolean;
  busy?: boolean;
  executed?: boolean;
  error?: string;
  onConfirm: (editedArgs: Record<string, unknown>) => void;
}) {
  const [args, setArgs] = useState<Record<string, unknown>>(proposal.args);

  return (
    <div className="ai-tool-card">
      <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="row" style={{ gap: 8 }}>
          <Wrench size={16} color="#d97706" />
          <strong>Function Calling: {proposal.title}</strong>
        </div>
        <Badge tone={executed ? '' : 'warning'}>
          {executed ? 'Đã thực thi vào CSDL' : `Hàm: ${proposal.name}`}
        </Badge>
      </div>

      <p className="small muted" style={{ margin: 0 }}>
        {proposal.summary}
      </p>

      {proposal.impactPreview.length > 0 && (
        <div className="ai-metrics-row">
          {proposal.impactPreview.map((item) => (
            <div key={item.label} className="ai-metric-chip">
              <span>{item.label}</span>
              <strong>{masked && item.value.includes('₫') ? '•••••• ₫' : item.value}</strong>
            </div>
          ))}
        </div>
      )}

      {(proposal.name === 'add_transaction' ||
        proposal.name === 'update_transaction' ||
        proposal.name === 'create_budget') &&
        !executed && (
          <div className="ai-tool-form">
            {'amountVnd' in args && (
              <label>
                Số tiền (VND)
                <input
                  type="number"
                  min={1}
                  value={Number(args.amountVnd ?? 0)}
                  onChange={(e) => setArgs({ ...args, amountVnd: Number(e.target.value) })}
                />
              </label>
            )}
            {'category' in args && (
              <label>
                Danh mục
                <select
                  value={String(args.category ?? 'Khác')}
                  onChange={(e) => setArgs({ ...args, category: e.target.value })}
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {'description' in args && (
              <label>
                Mô tả
                <input
                  type="text"
                  value={String(args.description ?? '')}
                  onChange={(e) => setArgs({ ...args, description: e.target.value })}
                />
              </label>
            )}
            {'date' in args && (
              <label>
                Ngày
                <input
                  type="date"
                  value={String(args.date ?? '')}
                  onChange={(e) => setArgs({ ...args, date: e.target.value })}
                />
              </label>
            )}
          </div>
        )}

      {error && (
        <div className="row small" style={{ color: '#c24139', gap: 6 }}>
          <AlertTriangle size={14} />
          <span>{error}</span>
        </div>
      )}

      <div className="row" style={{ gap: 8 }}>
        <Button variant="primary" disabled={busy || executed} onClick={() => onConfirm(args)}>
          {executed ? <CheckCircle2 size={16} /> : <Wrench size={15} />}
          {executed ? 'Đã ghi vào Cơ sở dữ liệu' : busy ? 'Đang thực thi…' : 'Xác nhận thực thi hàm hệ thống'}
        </Button>
      </div>
    </div>
  );
}

export function AiWebCitationsCard({ response }: { response: AiAgentResponse }) {
  const citations = response.citations ?? [];
  if (!citations.length && response.mode !== 'web_search') return null;

  return (
    <div className="ai-sql-card ai-citations-card">
      <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="row" style={{ gap: 8 }}>
          <Globe size={17} color="#0284c7" />
          <strong>Tra cứu thị trường &amp; Nguồn tham chiếu (Mới nhất)</strong>
        </div>
        <Badge>{response.model}</Badge>
      </div>
      <p className="small" style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
        {response.narrative}
      </p>
      {citations.length > 0 ? (
        <div className="stack" style={{ gap: 6 }}>
          <span className="meta muted">Nguồn trích dẫn kiểm chứng:</span>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            {citations.map((c) => (
              <a
                key={c.url}
                href={c.url}
                target="_blank"
                rel="noopener noreferrer"
                className="ai-citation-link"
              >
                <span>{c.title}</span>
                <ExternalLink size={12} />
              </a>
            ))}
          </div>
        </div>
      ) : (
        <p className="meta muted" style={{ margin: 0 }}>
          Chưa có kết nối Web Search trực tiếp lúc này; các chỉ số cá nhân vẫn được đọc chuẩn xác từ sổ cái.
        </p>
      )}
    </div>
  );
}
