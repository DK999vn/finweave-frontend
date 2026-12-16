// Agent v2: gọi model qua API kiểu OpenAI (OpenRouter, hoặc endpoint OpenAI-compatible của Gemini).
//
// Gọi thẳng, không qua lớp dịch Gemini <-> OpenAI của openrouter-bridge.ts, để giữ nguyên ba thứ mà lớp dịch làm mất:
// - `id` của từng lời gọi công cụ (ghép kết quả công cụ đúng lời gọi);
// - `reasoning_details` (thought signature của Gemini 3: phải gửi lại nguyên vẹn ở vòng sau, thiếu là lỗi 400 hoặc câu rỗng);
// - `finish_reason` (biết câu trả lời bị cắt vì hết token, thay vì tưởng model trả rỗng).
import { getModelChain } from '../model-manifest.ts';
import { recordAiCallUsage } from '../openrouter-bridge.ts';

export interface LlmToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export interface LlmMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: LlmToolCall[];
  tool_call_id?: string;
  /** Giữ nguyên từ phản hồi của model và gửi lại ở vòng sau (OpenRouter). */
  reasoning_details?: unknown;
}

export interface LlmToolSpec {
  type: 'function';
  function: { name: string; description: string; parameters: Record<string, unknown> };
}

export type ReasoningEffort = 'minimal' | 'low' | 'medium' | 'high';

export interface LlmRequest {
  messages: LlmMessage[];
  tools?: LlmToolSpec[];
  toolChoice?: 'auto' | 'none' | 'required';
  maxTokens: number;
  reasoning?: ReasoningEffort;
  /** Mốc thời gian tuyệt đối (ms) phải xong. */
  deadline: number;
  fetcher?: typeof fetch;
}

export interface LlmResult {
  message: LlmMessage;
  finishReason: string;
  model: string;
  latencyMs: number;
  usage: { promptTokens: number; completionTokens: number; reasoningTokens: number; costUsd: number };
}

export type LlmErrorKind = 'unconfigured' | 'quota' | 'timeout' | 'unavailable' | 'bad_request';

export class LlmError extends Error {
  readonly kind: LlmErrorKind;
  readonly status?: number;
  constructor(message: string, kind: LlmErrorKind, status?: number) {
    super(message);
    this.kind = kind;
    if (status !== undefined) this.status = status;
  }
}

interface Endpoint {
  url: string;
  key: string;
  models: string[];
  openRouter: boolean;
}

/** Model của Agent v2: FW_AGENT_MODEL, rồi OPENROUTER_MODEL, rồi chuỗi `chat` trong model-manifest. */
export function agentModels(env: NodeJS.ProcessEnv = process.env): string[] {
  const chain = getModelChain('chat');
  const forced = (env.FW_AGENT_MODEL || env.OPENROUTER_MODEL || '').trim();
  const list = forced ? [forced, ...chain] : chain;
  return [...new Set(list)];
}

export function resolveEndpoint(env: NodeJS.ProcessEnv = process.env): Endpoint | null {
  const orKey = env.OPENROUTER_API_KEY?.trim();
  if (orKey) {
    const models = agentModels(env).map((m) => (m.includes('/') ? m : `google/${m}`));
    return { url: 'https://openrouter.ai/api/v1/chat/completions', key: orKey, models, openRouter: true };
  }
  const gKey = env.GEMINI_API_KEY?.trim();
  if (gKey) {
    const models = agentModels(env).map((m) => m.replace(/^google\//, ''));
    return { url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', key: gKey, models, openRouter: false };
  }
  return null;
}

export function isAgentLlmConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return resolveEndpoint(env) !== null;
}

function buildBody(ep: Endpoint, req: LlmRequest, model: string): Record<string, unknown> {
  const body: Record<string, unknown> = {
    model,
    messages: req.messages.map((m) => {
      const out: Record<string, unknown> = { role: m.role, content: m.content };
      if (m.tool_calls?.length) out.tool_calls = m.tool_calls;
      if (m.tool_call_id) out.tool_call_id = m.tool_call_id;
      if (ep.openRouter && m.reasoning_details !== undefined) out.reasoning_details = m.reasoning_details;
      return out;
    }),
    max_tokens: req.maxTokens,
  };
  if (req.tools?.length) {
    body.tools = req.tools;
    body.tool_choice = req.toolChoice ?? 'auto';
  }
  if (ep.openRouter) {
    // Chỉ đi qua nhà cung cấp không lưu/huấn luyện trên dữ liệu và hỗ trợ đủ tham số đã gửi (tools, reasoning).
    body.provider = { data_collection: 'deny', require_parameters: true };
    body.usage = { include: true };
    // Token suy luận bị tính vào max_tokens: không loại bỏ (exclude) để nhận reasoning_details mà gửi lại.
    if (req.reasoning) body.reasoning = { effort: req.reasoning };
    const fallbacks = ep.models.filter((m) => m !== model);
    if (fallbacks.length) body.models = [model, ...fallbacks].slice(0, 3);
  } else if (req.reasoning) {
    body.reasoning_effort = req.reasoning === 'minimal' ? 'low' : req.reasoning;
  }
  return body;
}

function errorKind(status: number): LlmError['kind'] {
  if (status === 402 || status === 429) return 'quota';
  if (status === 400 || status === 404 || status === 422) return 'bad_request';
  return 'unavailable';
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Một lời gọi model. Thử lại 1 lần với lỗi 429/5xx/mạng nếu còn thời gian. Không bao giờ chờ quá `deadline`. */
export async function callAgentModel(req: LlmRequest, env: NodeJS.ProcessEnv = process.env): Promise<LlmResult> {
  const ep = resolveEndpoint(env);
  if (!ep) throw new LlmError('Chưa cấu hình khóa model (OPENROUTER_API_KEY hoặc GEMINI_API_KEY)', 'unconfigured');
  const fetcher = req.fetcher ?? fetch;
  const model = ep.models[0]!;
  let lastError: LlmError | null = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    const remaining = req.deadline - Date.now();
    if (remaining < 800) break;
    const started = Date.now();
    try {
      const res = await fetcher(ep.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ep.key}`, 'X-Title': 'FinWeave' },
        body: JSON.stringify(buildBody(ep, req, model)),
        signal: AbortSignal.timeout(Math.min(remaining, 20_000)),
      });
      const text = await res.text();
      let json: any = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }
      const providerError = json?.error;
      if (!res.ok || providerError || !json?.choices?.length) {
        const status = !res.ok ? res.status : Number(providerError?.code) || 502;
        recordAiCallUsage(false, model);
        lastError = new LlmError(`Model ${status}: ${String(providerError?.message ?? text).slice(0, 300)}`, errorKind(status), status);
        if (lastError.kind === 'bad_request' || (lastError.kind === 'quota' && status === 402)) throw lastError;
        await sleep(400);
        continue;
      }
      const choice = json.choices[0];
      const msg = choice.message ?? {};
      const content =
        typeof msg.content === 'string' ? msg.content : Array.isArray(msg.content) ? msg.content.map((c: any) => c?.text ?? '').join('') : null;
      const toolCalls: LlmToolCall[] = (Array.isArray(msg.tool_calls) ? msg.tool_calls : []).map((c: any, i: number) => ({
        id: String(c?.id || `call_${Date.now()}_${i}`),
        type: 'function',
        function: { name: String(c?.function?.name ?? ''), arguments: String(c?.function?.arguments ?? '{}') },
      }));
      const usage = json.usage ?? {};
      recordAiCallUsage(true, String(json.model ?? model), usage);
      return {
        message: {
          role: 'assistant',
          content: content && content.trim() ? content : null,
          ...(toolCalls.length ? { tool_calls: toolCalls } : {}),
          ...(msg.reasoning_details !== undefined ? { reasoning_details: msg.reasoning_details } : {}),
        },
        finishReason: String(choice.finish_reason ?? 'stop'),
        model: String(json.model ?? model),
        latencyMs: Date.now() - started,
        usage: {
          promptTokens: Number(usage.prompt_tokens ?? 0) || 0,
          completionTokens: Number(usage.completion_tokens ?? 0) || 0,
          reasoningTokens: Number(usage.completion_tokens_details?.reasoning_tokens ?? 0) || 0,
          costUsd: Number(usage.cost ?? 0) || 0,
        },
      };
    } catch (error) {
      if (error instanceof LlmError) throw error;
      recordAiCallUsage(false, model);
      const timedOut = (error as any)?.name === 'TimeoutError' || (error as any)?.name === 'AbortError';
      lastError = new LlmError(String((error as Error)?.message ?? error).slice(0, 200), timedOut ? 'timeout' : 'unavailable');
      if (timedOut) break;
      await sleep(300);
    }
  }
  throw lastError ?? new LlmError('Hết thời gian chờ model', 'timeout');
}
