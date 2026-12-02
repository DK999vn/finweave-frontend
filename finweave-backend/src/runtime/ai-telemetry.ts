import { getGeminiCircuitStates, type CircuitState } from './gemini-chain.ts';

export type AiProviderName = 'gemini' | 'groq' | 'tavily' | 'deterministic';

export interface AiTurnTelemetryEntry {
  ts: string;
  mode: string;
  provider: AiProviderName;
  model: string;
  fallbackUsed: boolean;
  fallbackReason?: string;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  toolCallsCount: number;
  numericGuardPassed: boolean;
}

export interface AiTelemetrySummary {
  totalTurns: number;
  fallbackTurns: number;
  fallbackRatePct: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  totalPromptTokens: number;
  totalCompletionTokens: number;
  estimatedTotalCostUsd: number;
  byProvider: Record<string, number>;
  byModel: Record<string, number>;
  circuits: Array<{ key: string; state: CircuitState; failures: number; openUntilIso: string | null }>;
  recentFallbacks: Array<{ ts: string; mode: string; provider: string; model: string; reason: string; latencyMs: number }>;
}

// Đơn giá tham khảo theo 1M token (USD), gói trả phí — chỉ dùng để theo dõi ước lượng nội bộ, không phải hóa đơn.
// Nguồn: tài liệu thiết kế AI, mục 4.1 (kiểm 29/11/2026). gemini-3.8-flash tăng lên 1,50 / 7,50 từ 01/01/2027.
// gemini-3.6-flash chưa có giá trong tài liệu: tạm dùng giá 3.8-flash để ước tính không bị thấp hơn thực tế.
const MODEL_PRICE_PER_1M: Record<string, { inUsd: number; outUsd: number }> = {
  'gemini-3.5-flash-lite': { inUsd: 0.3, outUsd: 2.5 },
  'gemini-3.6-flash': { inUsd: 0.75, outUsd: 3.75 },
  'gemini-3.8-flash': { inUsd: 0.75, outUsd: 3.75 },
  'llama-3.3-70b-versatile': { inUsd: 0.0, outUsd: 0.0 },
  'openai/gpt-oss-120b': { inUsd: 0.0, outUsd: 0.0 },
};

const MAX_RECORDS = 500;
const records: AiTurnTelemetryEntry[] = [];

export function estimateTurnCostUsd(model: string, promptTokens: number, completionTokens: number): number {
  const rate = MODEL_PRICE_PER_1M[model];
  if (!rate) return 0;
  const cost = (Math.max(0, promptTokens) * rate.inUsd + Math.max(0, completionTokens) * rate.outUsd) / 1_000_000;
  return Number(cost.toFixed(6));
}

export function extractGeminiUsageTokens(geminiJson: any): { promptTokens: number; completionTokens: number } {
  const usage = geminiJson?.usageMetadata;
  return {
    promptTokens: Math.max(0, Number(usage?.promptTokenCount ?? 0) || 0),
    completionTokens: Math.max(0, Number(usage?.candidatesTokenCount ?? 0) || 0),
  };
}

export function recordAiTurnTelemetry(
  entry: Omit<AiTurnTelemetryEntry, 'ts' | 'estimatedCostUsd'> & { ts?: string; estimatedCostUsd?: number },
): AiTurnTelemetryEntry {
  const full: AiTurnTelemetryEntry = {
    ...entry,
    ts: entry.ts ?? new Date().toISOString(),
    latencyMs: Math.max(0, Math.round(entry.latencyMs)),
    promptTokens: Math.max(0, Math.round(entry.promptTokens)),
    completionTokens: Math.max(0, Math.round(entry.completionTokens)),
    estimatedCostUsd:
      entry.estimatedCostUsd ?? estimateTurnCostUsd(entry.model, entry.promptTokens, entry.completionTokens),
  };
  records.push(full);
  if (records.length > MAX_RECORDS) records.shift();
  return full;
}

export function resetAiTelemetry(): void {
  records.length = 0;
}

export function getAiTelemetrySummary(): AiTelemetrySummary {
  const totalTurns = records.length;
  const byProvider: Record<string, number> = {};
  const byModel: Record<string, number> = {};
  let fallbackTurns = 0;
  let latencySum = 0;
  let totalPromptTokens = 0;
  let totalCompletionTokens = 0;
  let estimatedTotalCostUsd = 0;
  const latencies: number[] = [];

  for (const r of records) {
    if (r.fallbackUsed) fallbackTurns += 1;
    latencySum += r.latencyMs;
    latencies.push(r.latencyMs);
    totalPromptTokens += r.promptTokens;
    totalCompletionTokens += r.completionTokens;
    estimatedTotalCostUsd += r.estimatedCostUsd;
    byProvider[r.provider] = (byProvider[r.provider] ?? 0) + 1;
    byModel[r.model] = (byModel[r.model] ?? 0) + 1;
  }

  latencies.sort((a, b) => a - b);
  const p95Idx = latencies.length ? Math.min(latencies.length - 1, Math.floor(latencies.length * 0.95)) : 0;

  const recentFallbacks = records
    .filter((r) => r.fallbackUsed)
    .slice(-10)
    .reverse()
    .map((r) => ({
      ts: r.ts,
      mode: r.mode,
      provider: r.provider,
      model: r.model,
      reason: r.fallbackReason ?? 'fallback',
      latencyMs: r.latencyMs,
    }));

  return {
    totalTurns,
    fallbackTurns,
    fallbackRatePct: totalTurns ? Number(((fallbackTurns / totalTurns) * 100).toFixed(1)) : 0,
    avgLatencyMs: totalTurns ? Math.round(latencySum / totalTurns) : 0,
    p95LatencyMs: latencies.length ? latencies[p95Idx] : 0,
    totalPromptTokens,
    totalCompletionTokens,
    estimatedTotalCostUsd: Number(estimatedTotalCostUsd.toFixed(6)),
    byProvider,
    byModel,
    circuits: getGeminiCircuitStates(),
    recentFallbacks,
  };
}
