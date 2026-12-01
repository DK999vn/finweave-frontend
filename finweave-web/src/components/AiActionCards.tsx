import { useEffect, useRef, useState } from 'react';
import * as echarts from 'echarts/core';
import { LineChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';
import {
  AlertTriangle,
  ArrowRight,
  BellRing,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  ExternalLink,
  EyeOff,
  FileSpreadsheet,
  Fingerprint,
  Globe,
  Heart,
  Lock,
  QrCode,
  Shield,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Tag,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import { fmtVnd } from '../domain/plan-aim-engine';
import { parseSearchSuggestionLinks } from '../domain/grounding-suggestions';
import { simulatePurchaseDecision, tierDisplayLabel, type ShoppingProductOption } from '../domain/shopping-decision';
import type { PaymentIntentCardPayload } from '../domain/agent-wallet';
import type { Store } from '../domain/model';
import { CATEGORY_OPTIONS } from '../domain/tag-rules';
import type { AiAgentResponse, ReasoningStep, ToolCallProposal } from '../services/ai-agent';
import { dataMode } from '../services/api';
import { verifyStepUpPasskey } from '../services/passkey';
import { Badge, Button } from './ui';
import { SafeToSpendImpact } from '../features/SafeToSpendImpact';
import './ai-cards.css';

echarts.use([LineChart, GridComponent, TooltipComponent, LegendComponent, SVGRenderer]);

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
          <Sparkles size={18} color="#c83228" />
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

      {proposal.name === 'add_transaction' && <SafeToSpendImpact args={args} executed={executed} masked={masked} />}

      {Array.isArray(args.lineItems) && args.lineItems.length > 0 && (
        <div className="table-wrap" aria-label="Chi tiết các món trên hóa đơn OCR">
          <table>
            <thead>
              <tr>
                <th>Món hàng OCR</th>
                <th>Danh mục</th>
                <th>Nhu cầu</th>
                <th>Thành tiền</th>
              </tr>
            </thead>
            <tbody>
              {(args.lineItems as Array<Record<string, unknown>>).slice(0, 12).map((li, idx) => (
                <tr key={idx}>
                  <td>{String(li.itemName ?? li.name ?? 'Món hàng')}</td>
                  <td>{String(li.category ?? 'Ăn uống')}</td>
                  <td>
                    <Badge tone={li.needTier === 'needs' ? 'planned' : 'warning'}>
                      {li.needTier === 'needs' ? 'Thiết yếu' : li.needTier === 'unexpected' ? 'Phát sinh' : 'Mong muốn'}
                    </Badge>
                  </td>
                  <td>{masked ? '•••••• ₫' : fmtVnd(Number(li.lineTotalVnd ?? li.amountVnd ?? 0))}</td>
                </tr>
              ))}
            </tbody>
          </table>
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

export function GroundingSearchSuggestionsSection({ response }: { response: AiAgentResponse }) {
  const suggestions = response.groundingSearchSuggestions;
  const links = parseSearchSuggestionLinks(suggestions);
  if (!links.length) return null;

  const retrievedLabel = (() => {
    const raw = suggestions?.retrievedAt;
    if (!raw) return '';
    const ts = Date.parse(raw);
    if (!Number.isFinite(ts)) return '';
    return new Date(ts).toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  })();

  return (
    <div
      className="ai-search-suggestions"
      data-testid="grounding-search-suggestions"
      aria-label="Google Search Suggestions"
    >
      <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
        <span className="meta muted">Gợi ý tìm kiếm từ Google (Search Suggestions):</span>
        {retrievedLabel ? <span className="meta muted">Tra cứu lúc {retrievedLabel}</span> : null}
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        {links.map((item) => (
          <a
            key={item.url}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="ai-suggestion-chip"
            data-testid="grounding-suggestion-chip"
          >
            <Globe size={12} />
            <span>{item.label}</span>
            <ExternalLink size={11} />
          </a>
        ))}
      </div>
    </div>
  );
}

export function AiWebCitationsCard({ response }: { response: AiAgentResponse }) {
  const citations = response.citations ?? [];
  const suggestionLinks = parseSearchSuggestionLinks(response.groundingSearchSuggestions);
  if (!citations.length && !suggestionLinks.length && response.mode !== 'web_search') return null;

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
            {citations.map((c) =>
              c.sourceType === 'knowledge_base' ? (
                <div key={c.url} className="ai-rag-kb-pill">
                  <Badge tone="planned">[Tri thức FinWeave]</Badge>
                  <span>{c.title.replace(/^\[Tri thức FinWeave\]\s*/, '')}</span>
                  {c.effectiveDate ? <span className="meta muted">({c.effectiveDate})</span> : null}
                </div>
              ) : (
                <a
                  key={c.url}
                  href={c.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ai-citation-link"
                >
                  <Badge>[Web URL]</Badge>
                  <span>{c.title}</span>
                  <ExternalLink size={12} />
                </a>
              ),
            )}
          </div>
        </div>
      ) : (
        <p className="meta muted" style={{ margin: 0 }}>
          Chưa có kết nối Web Search trực tiếp lúc này; các chỉ số cá nhân vẫn được đọc chuẩn xác từ sổ cái.
        </p>
      )}
      <GroundingSearchSuggestionsSection response={response} />
    </div>
  );
}

export function AiShoppingDecisionCard({
  response,
  store,
  masked = false,
  onSaveWishlist,
  onOpenPlanAim,
  onPrepareCheckout,
}: {
  response: AiAgentResponse;
  store?: Store | null;
  masked?: boolean;
  onSaveWishlist?: (item: ShoppingProductOption, targetPriceVnd: number) => Promise<void> | void;
  onOpenPlanAim?: (item: ShoppingProductOption) => void;
  onPrepareCheckout?: (item: ShoppingProductOption) => void;
}) {
  const payload = response.shoppingDecision;
  const [selectedId, setSelectedId] = useState(payload?.selectedProductId || payload?.products[0]?.id || '');
  const [months, setMonths] = useState(payload?.simulation.installmentMonths || 6);
  const [downPaymentPct, setDownPaymentPct] = useState(payload?.simulation.downPaymentPct || 30);
  const [savingId, setSavingId] = useState('');
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});

  if (!payload || !payload.products.length) return null;

  const selected = payload.products.find((p) => p.id === selectedId) ?? payload.products[0];
  const isInitialState =
    selected.id === payload.selectedProductId &&
    months === payload.simulation.installmentMonths &&
    downPaymentPct === payload.simulation.downPaymentPct;

  const sim =
    store && !isInitialState
      ? simulatePurchaseDecision(
        store,
        {
          title: selected.title,
          priceVnd: selected.priceVnd,
          category: selected.category,
          query: payload.query,
        },
        {
          clockIso: store.clock,
          installmentMonths: months,
          downPaymentPct,
          perks:
            selected.bestPerk.estimatedSavingVnd > 0
              ? [
                {
                  id: `perk-${selected.id}`,
                  providerName: selected.bestPerk.providerName,
                  title: selected.bestPerk.title,
                  categoryScope: 'all',
                  cashbackRate: selected.bestPerk.estimatedSavingVnd / Math.max(1, selected.priceVnd),
                  maxDiscountVnd: selected.bestPerk.estimatedSavingVnd,
                  minSpendVnd: 0,
                },
              ]
              : undefined,
        },
      )
      : payload.simulation;

  const fmt = (n: number) => (masked ? '•••••• ₫' : fmtVnd(n));
  const maxMonths = selected.tier === 'tier3_major_asset' ? 60 : 24;
  const verdictTone =
    sim.verdictTone === 'positive' ? 'planned' : sim.verdictTone === 'warning' ? 'warning' : 'error';

  const handleSave = async () => {
    if (masked || savingId || !onSaveWishlist) return;
    const targetVnd = Math.min(selected.priceVnd, Math.round(selected.priceSignal.min90dVnd * 0.98));
    setSavingId(selected.id);
    try {
      await onSaveWishlist(selected, targetVnd);
      setSavedIds((prev) => ({ ...prev, [selected.id]: true }));
    } finally {
      setSavingId('');
    }
  };

  return (
    <section className="ai-shopping-card" aria-label="Shopping Copilot & Ma trận quyết định mua">
      <div className="ai-shopping-header">
        <span className="row" style={{ gap: 6 }}>
          <ShoppingBag size={16} />
          <strong>Shopping Copilot · {tierDisplayLabel(payload.tier)}</strong>
        </span>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {payload.budgetCapVnd ? <Badge>Ngân sách lọc ≤ {fmt(payload.budgetCapVnd)}</Badge> : null}
          <Badge tone={verdictTone}>
            Affordability Score: {sim.affordabilityScore}/100 · {sim.verdictLabel}
          </Badge>
        </div>
      </div>

      <div className="ai-shopping-products" role="list" aria-label="Các lựa chọn sản phẩm">
        {payload.products.slice(0, 10).map((item) => { /* FR-SHOP-03: tối đa 10 thẻ */
          const isSelected = item.id === selected.id;
          const signalTone =
            item.priceSignal.verdict === 'great_deal_buy_now'
              ? 'planned'
              : item.priceSignal.verdict === 'overpriced_wait'
                ? 'error'
                : 'warning';
          return (
            <div
              key={item.id}
              role="listitem"
              className={`ai-shopping-product ${isSelected ? 'selected' : ''}`}
            >
              <button
                type="button"
                disabled={masked}
                onClick={() => {
                  setSelectedId(item.id);
                  if (item.tier === 'tier3_major_asset' && months < 12) setMonths(48);
                  if (item.tier !== 'tier3_major_asset' && months > 24) setMonths(6);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  margin: 0,
                  textAlign: 'left',
                  font: 'inherit',
                  color: 'inherit',
                  cursor: masked ? 'not-allowed' : 'pointer',
                  display: 'grid',
                  gap: 4,
                }}
              >
                <div className="row between" style={{ gap: 6, alignItems: 'flex-start' }}>
                  <strong>{item.title}</strong>
                  {isSelected ? <CheckCircle2 size={15} /> : null}
                </div>
                <span className="meta muted">{item.merchantName}</span>
                <strong>{fmt(item.priceVnd)}</strong>
              </button>
              <Badge tone={signalTone}>{item.priceSignal.label}</Badge>
              <span className="small muted">
                + {item.pros.slice(0, 2).join(' · ')}
              </span>
              {item.cons[0] ? <span className="small muted">- {item.cons[0]}</span> : null}
              <span className="small" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Tag size={12} /> {item.bestPerk.providerName}: -{fmt(item.bestPerk.estimatedSavingVnd)}
              </span>
              <a
                href={item.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="meta"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              >
                Xem nguồn <ExternalLink size={12} />
              </a>
            </div>
          );
        })}
      </div>

      <div className="ai-shopping-score-box">
        <div>
          <div className="small muted">Tác động Tiêu được &amp; Mục tiêu</div>
          <strong>
            {fmt(sim.safeToSpendBeforeVnd)} → {fmt(sim.safeToSpendAfterVnd)}
          </strong>
        </div>
        <div className="small">
          Trễ mục tiêu: <strong>{sim.goalDelayDays} ngày</strong> · Ưu đãi tốt nhất:{' '}
          <strong>{sim.bestPerk.providerName}</strong> (còn <strong>{fmt(sim.netPriceVnd)}</strong>)
        </div>
      </div>

      <div className="ai-shopping-sliders">
        <label className="ai-shopping-slider-item">
          <span className="row" style={{ gap: 6 }}>
            <SlidersHorizontal size={14} /> Số tháng trả góp: <strong>{months} tháng</strong>
          </span>
          <input
            type="range"
            min={3}
            max={maxMonths}
            step={3}
            aria-label="Số tháng trả góp"
            value={Math.min(maxMonths, months)}
            disabled={masked}
            onChange={(e) => setMonths(Number(e.target.value))}
          />
        </label>
        {selected.tier === 'tier3_major_asset' && (
          <label className="ai-shopping-slider-item">
            <span>
              Tỷ lệ trả trước: <strong>{downPaymentPct}%</strong>
            </span>
            <input
              type="range"
              min={20}
              max={60}
              step={5}
              aria-label="Tỷ lệ trả trước"
              value={downPaymentPct}
              disabled={masked}
              onChange={(e) => setDownPaymentPct(Number(e.target.value))}
            />
          </label>
        )}
      </div>

      {sim.tco && (
        <div className="ai-shopping-tco">
          <strong>TCO & DTI Tài sản lớn</strong>
          <span className="small">
            Giá lăn bánh ước tính: <strong>{fmt(sim.tco.rollingPriceVnd)}</strong> · Chi phí nuôi/tháng:{' '}
            <strong>{fmt(sim.tco.estimatedMonthlyTcoVnd)}</strong> · Góp ngân hàng:{' '}
            <strong>{fmt(sim.tco.monthlyLoanPaymentVnd)}/tháng</strong>
          </span>
          <span className="small">
            DTI dự kiến: <strong>{sim.tco.projectedDtiPct}%</strong> (
            {sim.tco.dtiSafe ? 'Ngưỡng an toàn ≤ 40%' : 'Cảnh báo vượt 40% thu nhập'})
          </span>
        </div>
      )}

      <div className="ai-shopping-matrix" aria-label="Ma trận 3 phương án thanh toán">
        {sim.options.map((opt) => (
          <div key={opt.id} className={`ai-shopping-option ${opt.recommended ? 'recommended' : ''}`}>
            <div className="row between" style={{ gap: 6 }}>
              <strong>{opt.label}</strong>
              {opt.recommended ? <Badge tone="planned">Khuyên dùng</Badge> : null}
            </div>
            <span className="small">Trả trước: {fmt(opt.upfrontVnd)}</span>
            <span className="small">
              Mỗi tháng: <strong>{fmt(opt.monthlyPaymentVnd)}</strong> ({opt.months} tháng)
            </span>
            <span className="small">Tổng chi: {fmt(opt.totalCostVnd)} · APR thực: {opt.effectiveAprPct}%</span>
            <span className="small">Trễ mục tiêu: {opt.goalDelayDays} ngày</span>
            <span className="meta muted">{opt.note}</span>
          </div>
        ))}
      </div>

      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <Button
          variant="primary"
          disabled={masked || savingId === selected.id}
          onClick={() => void handleSave()}
        >
          <Heart size={14} />{' '}
          {savedIds[selected.id]
            ? 'Đã lưu Wishlist'
            : savingId === selected.id
              ? 'Đang lưu...'
              : 'Lưu Wishlist & Canh giá'}
        </Button>
        {onOpenPlanAim && (
          <Button disabled={masked} onClick={() => onOpenPlanAim(selected)}>
            Đưa vào Plan & Aim <ArrowRight size={14} />
          </Button>
        )}
        {onPrepareCheckout && (
          <Button disabled={masked} onClick={() => onPrepareCheckout(selected)}>
            Tạo lệnh thanh toán VietQR
          </Button>
        )}
      </div>

      <GroundingSearchSuggestionsSection response={response} />

      <p className="meta muted" style={{ margin: 0 }}>
        {sim.disclaimer}
      </p>
    </section>
  );
}

export function AiRagEvidenceCard({ response, masked = false }: { response: AiAgentResponse; masked?: boolean }) {
  const rag = response.ragEvidence;
  if (!rag) return null;

  const fmt = (n: number) => (masked ? '•••••• ₫' : fmtVnd(n));

  return (
    <section className="ai-rag-card" aria-label="Bằng chứng truy xuất Hybrid RAG">
      <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="row" style={{ gap: 6 }}>
          <BookOpen size={16} />
          <strong>
            {rag.kind === 'personal_memory'
              ? '3-Way Hybrid RAG · Vector → SQL Ký ức chi tiêu'
              : 'Hybrid Knowledge RAG · Tri thức Tài chính Chuẩn VN'}
          </strong>
        </div>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <Badge tone="planned">{rag.embeddingEngine}</Badge>
          {rag.redactedPiiCount > 0 && <Badge tone="warning">Đã ẩn {rag.redactedPiiCount} PII</Badge>}
        </div>
      </div>

      {rag.memorySearch && (
        <div className="stack" style={{ gap: 8 }}>
          <div className="ai-rag-summary-bar">
            <span>
              Khớp: <strong>{rag.memorySearch.aggregation.matchCount} khoản</strong>
            </span>
            <span>
              Tổng cộng SQL (0 ₫ sai số): <strong>{fmt(rag.memorySearch.aggregation.totalAmountVnd)}</strong>
            </span>
            {rag.memorySearch.aggregation.topItem && (
              <span>
                Nhiều nhất:{' '}
                <strong>
                  {rag.memorySearch.aggregation.topItem.label} ({rag.memorySearch.aggregation.topItem.count} lần)
                </strong>
              </span>
            )}
          </div>
          <div className="ai-rag-hit-list">
            {rag.memorySearch.hits.slice(0, 8).map((h) => (
              <div key={`${h.sourceType}:${h.sourceRefId}`} className="ai-rag-hit">
                <div className="stack" style={{ gap: 2, minWidth: 0 }}>
                  <strong>{h.label}</strong>
                  <span className="meta muted">
                    {h.category} · {h.date || 'gần đây'} ·{' '}
                    {h.sourceType === 'receipt_line_item' ? 'Món hóa đơn OCR' : 'Giao dịch sổ cái'}
                  </span>
                </div>
                <strong style={{ whiteSpace: 'nowrap' }}>{fmt(h.amountVnd)}</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      {rag.computedCalculator && (
        <div className="ai-rag-calc-box">
          <strong>{rag.computedCalculator.summary}</strong>
        </div>
      )}

      {rag.knowledgeHits && rag.knowledgeHits.length > 0 && (
        <div className="ai-rag-hit-list">
          {rag.knowledgeHits.map((k) => (
            <div key={k.id} className="ai-rag-kb-item">
              <div className="row between" style={{ gap: 6, flexWrap: 'wrap' }}>
                <strong>[Tri thức FinWeave] {k.title}</strong>
                <span className="meta muted">
                  {k.docId} · Hiệu lực {k.effectiveDate}
                </span>
              </div>
              <span className="small muted">{k.sectionTitle} — {k.sourceReference}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function AiForecastRadarCard({
  response,
  masked = false,
  onPrepareBill,
}: {
  response: AiAgentResponse;
  masked?: boolean;
  onPrepareBill?: (merchant: string, amountVnd: number) => void;
}) {
  const radar = response.forecastRadar;
  const chartRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!radar || masked || !chartRef.current || !radar.cashflowForecast.points.length) return;
    const chart = echarts.init(chartRef.current, undefined, { renderer: 'svg' });
    const pts = radar.cashflowForecast.points;
    chart.setOption({
      animation: false,
      tooltip: {
        trigger: 'axis',
        formatter: (params: any) => {
          const list = Array.isArray(params) ? params : [params];
          return list
            .map((p: any) => `${p.seriesName}: ${Math.round(Number(p.value)).toLocaleString('vi-VN')} ₫`)
            .join('<br/>');
        },
      },
      legend: { data: ['P10 Thận trọng', 'P50 Trung vị', 'P90 Lạc quan'], bottom: 0, textStyle: { fontSize: 11 } },
      grid: { left: 52, right: 16, top: 16, bottom: 38 },
      xAxis: { type: 'category', data: pts.map((p) => p.label), axisLabel: { fontSize: 11 } },
      yAxis: { type: 'value', axisLabel: { fontSize: 11, formatter: (v: number) => `${Math.round(v / 1e6)}tr` } },
      series: [
        { name: 'P10 Thận trọng', type: 'line', data: pts.map((p) => p.p10Vnd), lineStyle: { type: 'dashed', color: '#d97706' } },
        { name: 'P50 Trung vị', type: 'line', data: pts.map((p) => p.p50Vnd), smooth: true, lineStyle: { width: 3, color: '#c83228' } },
        { name: 'P90 Lạc quan', type: 'line', data: pts.map((p) => p.p90Vnd), lineStyle: { type: 'dotted', color: '#0284c7' } },
      ],
    });
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(chartRef.current);
    return () => {
      ro.disconnect();
      chart.dispose();
    };
  }, [radar, masked]);

  if (!radar) return null;
  const fmt = (n: number) => (masked ? '•••••• ₫' : fmtVnd(n));

  return (
    <section className="ai-forecast-card" aria-label="Radar 7 Mô hình Dự báo Tài chính">
      <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="row" style={{ gap: 6 }}>
          <TrendingUp size={16} />
          <strong>Radar 7 Mô hình Dự báo Chủ động</strong>
        </span>
        <Badge tone={radar.runway.riskLevel === 'safe' ? 'planned' : radar.runway.riskLevel === 'watch' ? 'warning' : 'error'}>
          Runway: {radar.runway.runwayDays} ngày (đến {radar.runway.zeroBalanceDate})
        </Badge>
      </div>

      {masked ? (
        <div key="privacy" className="privacy-placeholder">
          <EyeOff size={18} /> Biểu đồ dự báo đã ẩn cùng số tiền
        </div>
      ) : (
        <div key="chart" className="ai-forecast-chart" ref={chartRef} aria-label="Biểu đồ dự báo dòng tiền P10 P50 P90" />
      )}

      <div className="ai-forecast-grid">
        <div className="ai-forecast-box">
          <strong>1–2. Cashflow & Runway</strong>
          <span className="small">Tiêu được: <strong>{fmt(radar.cashflowForecast.safeToSpendVnd)}</strong></span>
          <span className="small">Đốt tiền BQ/ngày: {fmt(radar.runway.weightedDailyBurnVnd)}</span>
        </div>

        <div className="ai-forecast-box">
          <strong>3. Hóa đơn định kỳ & Price-Creep</strong>
          {radar.recurringBills.upcoming30d.slice(0, 2).map((b) => (
            <div key={b.id} className="stack" style={{ gap: 4 }}>
              <span className="small">
                {b.merchant}: <strong>{fmt(b.expectedAmountVnd)}</strong> ({b.dueDate})
              </span>
              {onPrepareBill && (
                <Button disabled={masked} onClick={() => onPrepareBill(b.merchant, b.expectedAmountVnd)}>
                  <QrCode size={13} /> Chuẩn bị thanh toán VietQR
                </Button>
              )}
            </div>
          ))}
          {radar.recurringBills.priceCreepAlerts.map((pc) => (
            <span key={pc.merchant} className="small" style={{ color: '#b45309' }}>
              Tăng phí ẩn: {pc.merchant} +{pc.increasePct}% ({fmt(pc.previousMedianVnd)} → {fmt(pc.latestAmountVnd)})
            </span>
          ))}
        </div>

        <div className="ai-forecast-box">
          <strong>4–5. Chu kỳ Mua lại & Mùa vụ</strong>
          {radar.repurchaseAlerts.slice(0, 2).map((rep) => (
            <span key={rep.itemName} className="small">
              <BellRing size={12} /> {rep.itemName}: còn {rep.daysUntilDepletion} ngày ({fmt(rep.estimatedCostVnd)})
            </span>
          ))}
          {radar.seasonalAlerts.slice(0, 1).map((sa) => (
            <span key={sa.eventName} className="small">
              Mùa vụ {sa.eventName}: dự phòng +{sa.expectedSurgePct}% ({fmt(sa.recommendedReserveVnd)})
            </span>
          ))}
        </div>

        <div className="ai-forecast-box">
          <strong>6–7. Wishlist & Đạt mục tiêu</strong>
          {radar.wishlistSignals.slice(0, 2).map((wl) => (
            <span key={wl.title} className="small">
              {wl.title}: {fmt(wl.currentPriceVnd)} ({wl.label})
            </span>
          ))}
          {radar.goalForecasts.slice(0, 1).map((gf) => (
            <span key={gf.goalId} className="small">
              {gf.goalName}: dự kiến {gf.projectedCompletionDate} ({gf.onTrack ? 'Đúng tiến độ' : `Trễ ${gf.delayDays} ngày`})
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}

export function AiPaymentIntentCard({
  response,
  masked = false,
  onSettle,
}: {
  response: AiAgentResponse;
  masked?: boolean;
  onSettle?: (
    intent: NonNullable<PaymentIntentCardPayload['intent']>,
    passkeyVerified: boolean,
    passkeyProofToken?: string,
  ) => Promise<void> | void;
}) {
  const pi = response.paymentIntent;
  const [passkeyOk, setPasskeyOk] = useState(false);
  const [passkeyProofToken, setPasskeyProofToken] = useState<string | undefined>(undefined);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [passkeyError, setPasskeyError] = useState('');
  const [settling, setSettling] = useState(false);
  const [settled, setSettled] = useState(pi?.intent?.status === 'settled');

  if (!pi) return null;
  const fmt = (n: number) => (masked ? '•••••• ₫' : fmtVnd(n));

  const handleVerifyPasskey = async () => {
    if (masked || passkeyOk || passkeyBusy) return;
    setPasskeyError('');
    if (dataMode === 'backend') {
      setPasskeyBusy(true);
      try {
        const res = await verifyStepUpPasskey(pi.intent?.intentToken);
        if (res.verified && res.passkeyProofToken) {
          setPasskeyProofToken(res.passkeyProofToken);
          setPasskeyOk(true);
        } else {
          setPasskeyError('Chưa xác thực được Passkey WebAuthn.');
        }
      } catch (err: any) {
        setPasskeyError(err?.message || 'Cần liên kết Passkey trên thiết bị tại màn Thiết lập / Đăng nhập.');
      } finally {
        setPasskeyBusy(false);
      }
      return;
    }
    setPasskeyOk(true);
  };

  return (
    <section className="ai-payment-card" aria-label="Ví Ủy Quyền AI & VietQR Thanh toán">
      <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="row" style={{ gap: 6 }}>
          <Shield size={16} />
          <strong>Ví Ủy Quyền AI (5-Layer Spend Envelope)</strong>
        </span>
        {pi.allowed && pi.intent ? (
          <Badge tone={settled ? 'planned' : pi.intent.requiresPasskey && !passkeyOk ? 'warning' : 'planned'}>
            {settled
              ? 'PAID · Đã hạch toán Double-Entry'
              : pi.intent.requiresPasskey && !passkeyOk
                ? 'Yêu cầu xác thực Passkey (AP2)'
                : 'Sẵn sàng thanh toán'}
          </Badge>
        ) : (
          <Badge tone="error">Bị chặn: {pi.blockCode}</Badge>
        )}
      </div>

      <div className="ai-payment-layers">
        {pi.policyLayers.map((l) => (
          <span key={l.layer} className={`ai-policy-pill ${l.passed ? 'ok' : 'blocked'}`}>
            {l.layer}: {l.detail}
          </span>
        ))}
      </div>

      {!pi.allowed || !pi.intent ? (
        <div className="notice error" role="alert">
          {pi.blockReason || 'Giao dịch bị từ chối bởi chính sách bảo mật Ví Ủy Quyền AI.'}
        </div>
      ) : (
        <div className="stack" style={{ gap: 10 }}>
          <div className="ai-payment-summary">
            <div>
              <div className="small muted">Đơn vị nhận (Merchant Whitelist)</div>
              <strong>{pi.intent.merchantCanonical}</strong>
            </div>
            <div>
              <div className="small muted">Số tiền khóa cứng · Mã đối soát</div>
              <strong>
                {fmt(pi.intent.amountVnd)} · {pi.intent.billCode}
              </strong>
            </div>
          </div>

          {pi.intent.passkeyReasons.length > 0 && (
            <p className="small muted" style={{ margin: 0 }}>
              Lý do yêu cầu Passkey: {pi.intent.passkeyReasons.join('; ')}
            </p>
          )}

          <div className="ai-vietqr-box">
            <div className="row" style={{ gap: 6 }}>
              <QrCode size={15} />
              <strong>VietQR EMVCo Động (BIN {pi.intent.bankBin} · Memo {pi.intent.billCode})</strong>
            </div>
            <code className="ai-vietqr-code">{masked ? '•••••• (Ẩn mã VietQR)' : pi.intent.vietQrPayload}</code>
            {(pi.intent as { demoAccount?: boolean }).demoAccount && (
              <p className="small" role="note" style={{ color: 'var(--color-warning)', marginTop: 6 }}>
                Mã DEMO: chưa cấu hình tài khoản nhận thật, không chuyển tiền vào mã này.
              </p>
            )}
          </div>

          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            {pi.intent.requiresPasskey && !settled && (
              <Button
                disabled={masked || passkeyOk || passkeyBusy}
                onClick={() => void handleVerifyPasskey()}
              >
                <Fingerprint size={14} />
                {passkeyOk
                  ? 'Passkey đã xác thực'
                  : passkeyBusy
                    ? 'Đang xác thực Passkey...'
                    : 'Xác thực Passkey (AP2)'}
              </Button>
            )}
            <Button
              variant="primary"
              disabled={masked || settling || settled || (pi.intent.requiresPasskey && !passkeyOk)}
              onClick={async () => {
                if (!onSettle || !pi.intent || settling || settled) return;
                setSettling(true);
                setPasskeyError('');
                try {
                  await onSettle(pi.intent, passkeyOk || !pi.intent.requiresPasskey, passkeyProofToken);
                  setSettled(true);
                } catch (err: any) {
                  setPasskeyError(err?.message || 'Không thể hoàn tất thanh toán.');
                } finally {
                  setSettling(false);
                }
              }}
            >
              <CheckCircle2 size={14} />
              {settled
                ? 'PAID · Đã ghi sổ kép'
                : settling
                  ? 'Đang hạch toán...'
                  : 'Thanh toán mẫu & Ghi sổ giao dịch'}
            </Button>
          </div>
          {passkeyError && (
            <div className="notice error" role="alert">
              {passkeyError}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
