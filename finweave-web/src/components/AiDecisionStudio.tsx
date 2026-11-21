import aiQuantVisual from '../assets/optimized/brand/ai-quant-visual.webp';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  Brain,
  Calculator,
  Cpu,
  Database,
  LoaderCircle,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { useApp, PrivateText } from '../app/context';
import { money } from '../domain/selectors';
import {
  askHybridAiAdvisor,
  evaluatePurchaseDecision,
  generateSmartInsights,
  getAiSystemStats,
  loadAiConfig,
  resetAiSystemTelemetry,
  saveAiConfig,
  simulateIdleCashAllocation,
  type AiAdvisorConfig,
  type AiExecutionTelemetry,
  type AiSystemStats,
  type SmartInsight,
} from '../services/ai-advisor';
import { fetchLiveMarket, type LiveMarketSnapshot } from '../services/live-market';
import { Badge, Button } from './ui';

export type PromptIntentKind = 'purchase' | 'allocate' | 'insights' | 'general';

export interface ParsedPromptIntent {
  intent: PromptIntentKind;
  amount: number;
  payMode: 'one_off' | 'installment';
  months: number;
  appetite: 'safe' | 'balanced' | 'growth';
  title: string;
}

export interface MessageAiAnswer {
  text: string;
  engine: string;
  usedExternalLlm: boolean;
  telemetry?: AiExecutionTelemetry;
}

interface MessageAiEntry {
  loading: boolean;
  answer?: MessageAiAnswer;
  error?: string;
}

interface AiStudioContextValue {
  market: LiveMarketSnapshot | null;
  aiConfig: AiAdvisorConfig;
  updateAiConfig: (next: AiAdvisorConfig) => void;
  aiStats: AiSystemStats;
  resetTelemetry: () => void;
  insights: SmartInsight[];
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean | ((prev: boolean) => boolean)) => void;
  responses: Record<string, MessageAiEntry>;
  askForMessage: (messageKey: string, promptText: string, force?: boolean) => Promise<void>;
}

const AiStudioContext = createContext<AiStudioContextValue | null>(null);

export function parseVndAmount(prompt: string, fallback: number): number {
  const unitMatch = prompt.match(/(\d+(?:[.,]\d+)?)\s*(tỷ|ty|triệu|trieu|tr|củ|cu|k|nghìn|ngàn|nghin|ngan)\b/i);
  if (unitMatch) {
    const rawNum = Number(unitMatch[1].replace(',', '.'));
    const unit = unitMatch[2].toLowerCase();
    if (Number.isFinite(rawNum) && rawNum > 0) {
      if (unit === 'tỷ' || unit === 'ty') return Math.round(rawNum * 1_000_000_000);
      if (['triệu', 'trieu', 'tr', 'củ', 'cu'].includes(unit)) return Math.round(rawNum * 1_000_000);
      return Math.round(rawNum * 1_000);
    }
  }
  const plainMatch = prompt.match(/\b(\d{1,3}(?:[.,]\d{3})+|\d{6,11})\b/);
  if (plainMatch) {
    const numeric = Number(plainMatch[1].replace(/[.,]/g, ''));
    if (Number.isFinite(numeric) && numeric >= 100_000) return numeric;
  }
  return fallback;
}

export function detectPromptIntent(prompt: string): ParsedPromptIntent {
  const text = prompt.trim();
  const isPurchase =
    /có nên mua|có nên chi|mua\s+|sắm\s+|đổi máy|nâng cấp|laptop|iphone|macbook|điện thoại|xe máy|trả góp|trả thẳng/i.test(text);
  const isAllocate =
    /phân bổ|tiền nhàn rỗi|nhàn rỗi|đầu tư|vàng hay cổ phiếu|chia tiền|gửi tiết kiệm|khẩu vị rủi ro/i.test(text);
  const isInsights =
    /smart insight|chẩn đoán|bất thường|rủi ro dòng tiền|điểm đáng chú ý|tóm tắt rủi ro/i.test(text);

  const intent: PromptIntentKind = isPurchase ? 'purchase' : isAllocate ? 'allocate' : isInsights ? 'insights' : 'general';
  const defaultAmount = intent === 'allocate' ? 10_000_000 : 15_000_000;
  const amount = parseVndAmount(text, defaultAmount);
  const payMode: 'one_off' | 'installment' = /trả góp|góp\s+\d+\s*tháng/i.test(text) ? 'installment' : 'one_off';
  const monthMatch = text.match(/(\d{1,2})\s*tháng/i);
  const monthsRaw = monthMatch ? Number(monthMatch[1]) : 6;
  const months = monthsRaw === 3 || monthsRaw === 12 ? monthsRaw : 6;
  const appetite: 'safe' | 'balanced' | 'growth' = /an toàn|thận trọng|ít rủi ro/i.test(text)
    ? 'safe'
    : /tăng trưởng|mạo hiểm|lợi nhuận cao/i.test(text)
      ? 'growth'
      : 'balanced';

  const itemMatch = text.match(/(?:mua|sắm|nâng cấp)\s+([^?\d.,₫]+)/i);
  const title = itemMatch?.[1]?.trim().slice(0, 60) || 'Khoản mua sắm dự kiến';

  return { intent, amount, payMode, months, appetite, title };
}

export function AiStudioProvider({ children }: { children: ReactNode }) {
  const { store, period, masked, generation } = useApp();
  const [market, setMarket] = useState<LiveMarketSnapshot | null>(null);
  const [aiConfig, setAiConfig] = useState<AiAdvisorConfig>(() => loadAiConfig());
  const [aiStats, setAiStats] = useState<AiSystemStats>(() => getAiSystemStats(aiConfig));
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [responses, setResponses] = useState<Record<string, MessageAiEntry>>({});
  const inFlight = useRef(new Set<string>());

  useEffect(() => {
    void fetchLiveMarket().then(setMarket).catch(() => {});
  }, []);

  useEffect(() => {
    setResponses({});
    inFlight.current.clear();
  }, [generation]);

  const insights = useMemo(() => {
    if (!store) return [];
    return generateSmartInsights(store, period, market);
  }, [store, period, market]);

  const updateAiConfig = useCallback((next: AiAdvisorConfig) => {
    setAiConfig(next);
    saveAiConfig(next);
    setAiStats(getAiSystemStats(next));
  }, []);

  const resetTelemetry = useCallback(() => {
    resetAiSystemTelemetry();
    setAiStats(getAiSystemStats(aiConfig));
  }, [aiConfig]);

  const askForMessage = useCallback(
    async (messageKey: string, promptText: string, force = false) => {
      if (!store || masked || !promptText.trim()) return;
      if (inFlight.current.has(messageKey)) return;
      if (!force && responses[messageKey]?.answer) return;

      inFlight.current.add(messageKey);
      setResponses((prev) => ({ ...prev, [messageKey]: { loading: true } }));
      try {
        const res = await askHybridAiAdvisor(promptText, store, period, market, aiConfig);
        setAiStats(getAiSystemStats(aiConfig));
        setResponses((prev) => ({ ...prev, [messageKey]: { loading: false, answer: res } }));
      } catch (err) {
        setResponses((prev) => ({
          ...prev,
          [messageKey]: { loading: false, error: (err as Error).message || 'Không gọi được AI Gateway.' },
        }));
      } finally {
        inFlight.current.delete(messageKey);
      }
    },
    [store, period, market, aiConfig, masked, responses],
  );

  const value = useMemo<AiStudioContextValue>(
    () => ({
      market,
      aiConfig,
      updateAiConfig,
      aiStats,
      resetTelemetry,
      insights,
      settingsOpen,
      setSettingsOpen,
      responses,
      askForMessage,
    }),
    [market, aiConfig, updateAiConfig, aiStats, resetTelemetry, insights, settingsOpen, responses, askForMessage],
  );

  return <AiStudioContext.Provider value={value}>{children}</AiStudioContext.Provider>;
}

export function useAiStudio() {
  return useContext(AiStudioContext);
}

function activeProviderLabel(cfg: AiAdvisorConfig): string {
  if (cfg.provider === 'gemini' && cfg.geminiKey) return 'Gemini · BYO Key';
  if (cfg.provider === 'server-proxy') return 'Server AI Proxy · Gemini 3 Flash';
  if (cfg.provider === 'ollama') return `Ollama (${cfg.ollamaModel})`;
  return 'FinWeave Quant Engine';
}

export function AiStudioHeaderBar() {
  const studio = useAiStudio();
  if (!studio) return null;
  const { aiConfig, updateAiConfig, aiStats, resetTelemetry, settingsOpen, setSettingsOpen } = studio;

  return (
    <section className="ai-chat-header stack" id="ai-decision-studio">
      <div className="row between" style={{ gap: 12, flexWrap: 'wrap' }}>
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <Badge>
            <Cpu size={13} /> {activeProviderLabel(aiConfig)}
          </Badge>
          <span className="meta muted">PII Guard bật · Kết hợp Sổ cái &amp; Giá Vàng/VN30 trực tiếp</span>
        </div>
        <Button
          type="button"
          variant="ghost"
          aria-expanded={settingsOpen}
          onClick={() => setSettingsOpen((prev) => !prev)}
        >
          <SlidersHorizontal size={15} /> Cấu hình AI &amp; API Key
        </Button>
      </div>

      {settingsOpen && (
        <div className="ai-settings-drawer card stack">
          <div className="ai-gateway-architecture fw-hub-diagram">
            <div className="ai-gateway-head row between">
              <div className="row" style={{ gap: 10 }}>
                <img src={aiQuantVisual} alt="" className="ai-quant-thumb" />
                <div>
                  <strong className="small" style={{ display: 'block' }}>
                    FinWeave Production AI Gateway · LLMOps &amp; Zero-Trust Guardrails
                  </strong>
                  <span className="meta muted">
                    PII Redaction → Semantic Cache (10m) → Rate &amp; Token Budget → Circuit Breaker → Output Verifier
                  </span>
                </div>
              </div>
              <Button type="button" variant="ghost" onClick={resetTelemetry}>
                <RotateCcw size={14} /> Đặt lại Cache &amp; Budget
              </Button>
            </div>

            <div className="ai-pipeline-lanes">
              <div className="ai-lane-node">
                <span className="ai-lane-dot active" aria-hidden="true" />
                <Shield size={15} />
                <div>
                  <strong>1. PII Sanitizer</strong>
                  <span>{aiConfig.strictPiiRedaction !== false ? `Đang bật (${aiStats.piiRedactedToday} ẩn)` : 'Tắt'}</span>
                </div>
              </div>
              <div className="ai-lane-connector" aria-hidden="true" />
              <div className="ai-lane-node">
                <span className="ai-lane-dot active" aria-hidden="true" />
                <Database size={15} />
                <div>
                  <strong>2. Semantic Cache</strong>
                  <span>{aiStats.cacheHitsToday} hits · 0 token</span>
                </div>
              </div>
              <div className="ai-lane-connector" aria-hidden="true" />
              <div className="ai-lane-node">
                <span className="ai-lane-dot active" aria-hidden="true" />
                <Zap size={15} />
                <div>
                  <strong>3. Token Ledger</strong>
                  <span>
                    {aiStats.tokensUsedToday.toLocaleString('vi-VN')} / {(aiConfig.dailyTokenBudget || 50000).toLocaleString('vi-VN')}
                  </span>
                </div>
              </div>
              <div className="ai-lane-connector" aria-hidden="true" />
              <div className="ai-lane-node">
                <span className={`ai-lane-dot ${aiStats.circuitState === 'CLOSED' ? 'active' : 'warn'}`} aria-hidden="true" />
                <ShieldCheck size={15} />
                <div>
                  <strong>4. Circuit &amp; Verifier</strong>
                  <span>
                    {aiStats.circuitState} · Fallback {aiStats.fallbacksTriggered}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="form-grid">
            <div className="field">
              <label htmlFor="ai-prov">Chế độ AI Cố vấn &amp; Routing Tier</label>
              <select
                id="ai-prov"
                value={aiConfig.provider}
                onChange={(e) => updateAiConfig({ ...aiConfig, provider: e.target.value as AiAdvisorConfig['provider'] })}
              >
                <option value="server-proxy">Tier 2 · Server AI Proxy (Gemini Backend — Đã gắn Key)</option>
                <option value="gemini">Tier 2 · Google Gemini (BYO API Key)</option>
                <option value="local-engine">Tier 1 · FinWeave Quant Engine (0 token · Offline 100%)</option>
                <option value="ollama">Tier 3 · Local Ollama (On-Premise SLM)</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="ai-budget">Hạn mức Token / ngày (Cost Control)</label>
              <input
                id="ai-budget"
                inputMode="numeric"
                value={String(aiConfig.dailyTokenBudget || 50000)}
                onChange={(e) =>
                  updateAiConfig({
                    ...aiConfig,
                    dailyTokenBudget: Math.max(2000, Number(e.target.value.replace(/\D/g, '')) || 50000),
                  })
                }
              />
            </div>
            <label className="check" style={{ alignSelf: 'end', minHeight: 42 }}>
              <input
                type="checkbox"
                checked={aiConfig.strictPiiRedaction !== false}
                onChange={(e) => updateAiConfig({ ...aiConfig, strictPiiRedaction: e.target.checked })}
              />
              <span>Bật PII Redaction (tự động ẩn STK/SĐT trước khi gọi LLM ngoài)</span>
            </label>
            {aiConfig.provider === 'gemini' && (
              <div className="field">
                <label htmlFor="ai-gemini-key">Gemini API Key (lưu tại trình duyệt)</label>
                <input
                  id="ai-gemini-key"
                  type="password"
                  placeholder="AQ.Ab8... hoặc AIza..."
                  value={aiConfig.geminiKey}
                  onChange={(e) => updateAiConfig({ ...aiConfig, geminiKey: e.target.value })}
                />
                <span className="meta muted">
                  Hỗ trợ cả key tiền tố <code>AQ...</code> (Vertex AI Studio mới) và <code>AIza...</code> từ aistudio.google.com/apikey.
                </span>
              </div>
            )}
            {aiConfig.provider === 'ollama' && (
              <>
                <div className="field">
                  <label htmlFor="ai-ollama-url">Ollama Endpoint</label>
                  <input
                    id="ai-ollama-url"
                    value={aiConfig.ollamaUrl}
                    onChange={(e) => updateAiConfig({ ...aiConfig, ollamaUrl: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="ai-ollama-model">Model name</label>
                  <input
                    id="ai-ollama-model"
                    value={aiConfig.ollamaModel}
                    onChange={(e) => updateAiConfig({ ...aiConfig, ollamaModel: e.target.value })}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export function AiChatWelcomeCards({
  onSelectPrompt,
  disabled,
}: {
  onSelectPrompt: (prompt: string) => void;
  disabled?: boolean;
}) {
  const studio = useAiStudio();
  const { masked } = useApp();
  if (!studio || masked) return null;

  const { insights } = studio;
  const starterCards = [
    {
      id: 'insights',
      icon: Sparkles,
      title: `Smart Insights (${insights.length})`,
      desc: insights[0]?.title || 'Chẩn đoán điểm bất thường & rủi ro dòng tiền',
      prompt: 'Phân tích chi tiết các Smart Insights và rủi ro dòng tiền kỳ này',
    },
    {
      id: 'purchase',
      icon: Calculator,
      title: 'Có nên mua / chi?',
      desc: 'Chấm điểm khả thi trả thẳng hoặc trả góp 0% theo số dư',
      prompt: 'Có nên mua Laptop 15.000.000 ₫ lúc này không? Nên trả thẳng hay trả góp?',
    },
    {
      id: 'allocate',
      icon: TrendingUp,
      title: 'Phân bổ tiền nhàn rỗi',
      desc: 'Tối ưu 3 giỏ: Quỹ dự phòng · Vàng SJC · Cổ phiếu VN30',
      prompt: 'Mình có 10.000.000 ₫ tiền nhàn rỗi, nên phân bổ vào Dự phòng, Vàng hay Cổ phiếu?',
    },
    {
      id: 'health',
      icon: Search,
      title: 'Kiểm tra sức khỏe tài chính',
      desc: 'Đối chiếu số dư thực tế, nhóm chi lớn nhất và mục tiêu',
      prompt: 'Tiền đang ở đâu? Tóm tắt rủi ro dòng tiền hiện tại của tôi',
    },
  ];

  return (
    <div className="ai-welcome-grid" role="group" aria-label="Gợi ý bắt đầu với Trợ lý AI">
      {starterCards.map((card) => (
        <button
          key={card.id}
          type="button"
          className="ai-starter-card"
          disabled={disabled}
          onClick={() => onSelectPrompt(card.prompt)}
        >
          <span className="ai-starter-icon" aria-hidden="true">
            <card.icon size={17} />
          </span>
          <span className="ai-starter-body">
            <strong>{card.title}</strong>
            <small className="muted">{card.desc}</small>
          </span>
        </button>
      ))}
    </div>
  );
}

export function AiMessageEnhancement({
  messageId,
  prompt,
  autoRun,
}: {
  messageId: string;
  prompt: string;
  autoRun: boolean;
}) {
  const studio = useAiStudio();
  const { store, period, masked } = useApp();
  const parsed = useMemo(() => detectPromptIntent(prompt), [prompt]);

  const [amount, setAmount] = useState(parsed.amount);
  const [payMode, setPayMode] = useState<'one_off' | 'installment'>(parsed.payMode);
  const [appetite, setAppetite] = useState<'safe' | 'balanced' | 'growth'>(parsed.appetite);
  const triggeredRef = useRef(false);

  useEffect(() => {
    setAmount(parsed.amount);
    setPayMode(parsed.payMode);
    setAppetite(parsed.appetite);
  }, [parsed]);

  const entry = studio?.responses[messageId];

  useEffect(() => {
    if (!studio || !autoRun || masked || triggeredRef.current || entry?.answer || entry?.loading) return;
    triggeredRef.current = true;
    void studio.askForMessage(messageId, prompt);
  }, [studio, autoRun, masked, messageId, prompt, entry]);

  const verdict = useMemo(() => {
    if (!store || parsed.intent !== 'purchase') return null;
    return evaluatePurchaseDecision(store, period, {
      title: parsed.title,
      amount,
      mode: payMode,
      months: parsed.months,
      essential: false,
      delayable: true,
    });
  }, [store, period, parsed.intent, parsed.title, parsed.months, amount, payMode]);

  const allocation = useMemo(() => {
    if (!store || !studio || parsed.intent !== 'allocate') return null;
    return simulateIdleCashAllocation(store, period, amount, appetite, studio.market);
  }, [store, period, studio, parsed.intent, amount, appetite]);

  if (!studio || masked || !store) return null;

  return (
    <div className="ai-inline-enhancement stack">
      {parsed.intent === 'purchase' && verdict && (
        <div className={`card stack verdict-card verdict-${verdict.tone}`}>
          <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
            <div className="row" style={{ gap: 6 }}>
              <Calculator size={15} />
              <Badge tone={verdict.tone === 'positive' ? '' : 'warning'}>{verdict.status}</Badge>
            </div>
            <strong>{verdict.score}/100</strong>
          </div>
          <p className="small">
            <strong>
              <PrivateText replacement="Đánh giá mua sắm đã ẩn">{verdict.headline}</PrivateText>
            </strong>
          </p>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {[10_000_000, 15_000_000, 25_000_000, 50_000_000].map((v) => (
              <button
                key={v}
                type="button"
                className={`chip ${amount === v ? 'active' : ''}`}
                onClick={() => setAmount(v)}
              >
                {(v / 1_000_000).toFixed(0)} tr
              </button>
            ))}
            <button
              type="button"
              className={`chip ${payMode === 'one_off' ? 'active' : ''}`}
              onClick={() => setPayMode('one_off')}
            >
              Trả thẳng
            </button>
            <button
              type="button"
              className={`chip ${payMode === 'installment' ? 'active' : ''}`}
              onClick={() => setPayMode('installment')}
            >
              Trả góp 0%
            </button>
          </div>
          <div className="quant-metrics">
            {verdict.metrics.map((m) => (
              <div key={m.label}>
                <span className="meta muted">{m.label}</span>
                <strong>
                  <PrivateText replacement="•••">{m.value}</PrivateText>
                </strong>
              </div>
            ))}
          </div>
          <p className="meta muted">
            <PrivateText replacement="Khuyến nghị đã ẩn">{verdict.recommendation}</PrivateText>
          </p>
        </div>
      )}

      {parsed.intent === 'allocate' && allocation && (
        <div className="card stack">
          <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
            <div className="row" style={{ gap: 6 }}>
              <TrendingUp size={15} />
              <strong className="small">Mô phỏng phân bổ {money(String(amount))}</strong>
            </div>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {(['safe', 'balanced', 'growth'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={`chip ${appetite === mode ? 'active' : ''}`}
                  onClick={() => setAppetite(mode)}
                >
                  {mode === 'safe' ? 'An toàn' : mode === 'balanced' ? 'Cân bằng' : 'Tăng trưởng'}
                </button>
              ))}
            </div>
          </div>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            {[10_000_000, 20_000_000, 50_000_000].map((v) => (
              <button
                key={v}
                type="button"
                className={`chip ${amount === v ? 'active' : ''}`}
                onClick={() => setAmount(v)}
              >
                {(v / 1_000_000).toFixed(0)} tr
              </button>
            ))}
          </div>
          <div className="quant-metrics three">
            {allocation.buckets.map((b) => (
              <div key={b.label}>
                <span className="meta muted">
                  {b.label} ({b.pct}%)
                </span>
                <strong>
                  <PrivateText replacement="•••">{money(String(b.amount))}</PrivateText>
                </strong>
                {b.assetHint && <span className="meta income-text">{b.assetHint}</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {parsed.intent === 'insights' && studio.insights.length > 0 && (
        <div className="stack">
          {studio.insights.slice(0, 3).map((ins) => (
            <div key={ins.id} className={`card insight-card insight-${ins.severity} stack`}>
              <div className="row between" style={{ gap: 8 }}>
                <strong className="small">{ins.title}</strong>
                <Badge tone={ins.severity === 'risk' || ins.severity === 'warning' ? 'warning' : ''}>
                  {ins.severity === 'risk' ? <AlertTriangle size={12} /> : <ShieldCheck size={12} />}{' '}
                  <PrivateText replacement="•••">{ins.metricValue}</PrivateText>
                </Badge>
              </div>
              <p className="meta muted">
                <PrivateText replacement="Nội dung đã ẩn">{ins.summary}</PrivateText>
              </p>
            </div>
          ))}
        </div>
      )}

      {entry?.loading ? (
        <div className="row meta muted" style={{ gap: 8 }}>
          <LoaderCircle size={15} className="spin" />
          <span>Đang tổng hợp phân tích từ Gemini AI Gateway…</span>
        </div>
      ) : entry?.answer ? (
        <div className="ai-llm-reply card stack">
          <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              <Badge>{entry.answer.engine}</Badge>
              {entry.answer.telemetry && <Badge>{entry.answer.telemetry.tier}</Badge>}
            </div>
            <div className="row" style={{ gap: 8 }}>
              {entry.answer.telemetry && (
                <span className="meta muted">
                  {entry.answer.telemetry.latencyMs}ms · PII ẩn: {entry.answer.telemetry.piiRedactedCount} · Cache:{' '}
                  {entry.answer.telemetry.cacheHit ? 'HIT' : 'MISS'}
                </span>
              )}
              <Button type="button" variant="ghost" onClick={() => void studio.askForMessage(messageId, prompt, true)}>
                Hỏi lại AI
              </Button>
            </div>
          </div>
          <pre className="ai-llm-pre">
            <PrivateText replacement="Nội dung phân tích AI đã ẩn theo chế độ riêng tư.">{entry.answer.text}</PrivateText>
          </pre>
        </div>
      ) : entry?.error ? (
        <div className="row between meta" style={{ gap: 8 }}>
          <span className="muted">{entry.error}</span>
          <Button type="button" variant="ghost" onClick={() => void studio.askForMessage(messageId, prompt, true)}>
            Thử gọi lại Gemini
          </Button>
        </div>
      ) : (
        <div>
          <Button type="button" variant="ghost" onClick={() => void studio.askForMessage(messageId, prompt, true)}>
            <Brain size={14} /> Phân tích sâu bằng Gemini →
          </Button>
        </div>
      )}
    </div>
  );
}
