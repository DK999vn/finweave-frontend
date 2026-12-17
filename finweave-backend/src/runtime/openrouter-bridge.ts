// Chuyển mọi lời gọi Gemini API sang OpenRouter khi có OPENROUTER_API_KEY (16/12/2026).
//
// Lý do: Gemini API ở Việt Nam bắt nạp trước tối thiểu 800.000 ₫. OpenRouter bán cùng các model Gemini, nạp từ 5 USD.
// Khoảng 10 file đang tự gọi `generativelanguage.googleapis.com`. Thay vì sửa từng file, lớp này bọc `globalThis.fetch`:
// - yêu cầu tới Gemini được dịch sang API kiểu OpenAI của OpenRouter, rồi dịch phản hồi ngược lại đúng dạng Gemini;
// - mọi địa chỉ khác đi thẳng, không đổi gì.
// Không có OPENROUTER_API_KEY thì không cài gì; code chạy như cũ với GEMINI_API_KEY.
//
// Giới hạn đã biết:
// - Công cụ `google_search` (grounding) không có trên OpenRouter: dịch sang công cụ tìm web của OpenRouter (`plugins: [{ id: 'web' }]`),
//   nguồn trích (`annotations` url_citation) trả về thành `groundingMetadata.groundingChunks` như Gemini (17/12/2026).
// - Yêu cầu gửi kèm `provider.data_collection = "deny"`: OpenRouter chỉ chọn nhà cung cấp không lưu hoặc huấn luyện trên dữ liệu.
import { AsyncLocalStorage } from 'node:async_hooks';

const GEMINI_HOST = 'generativelanguage.googleapis.com';
const OPENROUTER_BASE = 'https://openrouter.ai/api/v1';

/** Giá trị đặt vào chỗ "khóa Gemini" khi chạy qua OpenRouter. Không bao giờ rời máy chủ: lớp chuyển tiếp chặn trước. */
export const OPENROUTER_KEY_MARKER = 'openrouter-bridge';

/** Khóa để các module AI kiểm "đã cấu hình AI chưa". Ưu tiên OpenRouter, sau đó Gemini. */
export function aiProviderKey(env: NodeJS.ProcessEnv = process.env): string | undefined {
  if (env.OPENROUTER_API_KEY?.trim()) return OPENROUTER_KEY_MARKER;
  return env.GEMINI_API_KEY?.trim() || undefined;
}

/** Số liệu của một lượt hỏi AI: số lần gọi model và số token, để ghi vào nhật ký lượt dùng. */
export interface AiCallMeter {
  calls: number;
  failedCalls: number;
  promptTokens: number;
  completionTokens: number;
  /** Chi phí thật OpenRouter báo về (USD). */
  costUsd: number;
  models: Set<string>;
}

const meterStore = new AsyncLocalStorage<AiCallMeter>();

export function newAiCallMeter(): AiCallMeter {
  return { calls: 0, failedCalls: 0, promptTokens: 0, completionTokens: 0, costUsd: 0, models: new Set() };
}

/** Chạy `fn` với một bộ đếm riêng; mọi lời gọi model bên trong (kể cả lồng sâu) được cộng vào bộ đếm này. */
export function withAiCallMeter<T>(meter: AiCallMeter, fn: () => Promise<T>): Promise<T> {
  return meterStore.run(meter, fn);
}

// ---------- Dịch yêu cầu Gemini -> OpenAI ----------

type Json = any;

/** Schema của Gemini dùng kiểu viết hoa ('OBJECT') và `nullable`; JSON Schema của OpenAI dùng chữ thường và `type: [t, 'null']`. */
export function geminiSchemaToJsonSchema(schema: Json): Json {
  if (!schema || typeof schema !== 'object') return schema;
  if (Array.isArray(schema)) return schema.map(geminiSchemaToJsonSchema);
  const out: Json = {};
  for (const [key, value] of Object.entries(schema)) {
    if (key === 'nullable' || key === 'propertyOrdering') continue;
    if (key === 'type' && typeof value === 'string') out.type = value.toLowerCase();
    else if (key === 'properties' && value && typeof value === 'object') {
      out.properties = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, geminiSchemaToJsonSchema(v)]));
    } else if (key === 'items' || key === 'anyOf') out[key] = geminiSchemaToJsonSchema(value);
    else out[key] = value;
  }
  if (schema.nullable === true && typeof out.type === 'string') {
    out.type = [out.type, 'null'];
    // Claude kiểm chặt: enum của trường cho phép null cũng phải có null.
    if (Array.isArray(out.enum) && !out.enum.includes(null)) out.enum = [...out.enum, null];
  }
  // Anthropic (Claude) từ chối JSON schema có object thiếu additionalProperties: false.
  if (out.type === 'object' && out.properties && !('additionalProperties' in out)) out.additionalProperties = false;
  return out;
}

function partsToText(parts: Json[] | undefined): string {
  return (parts ?? []).map((p) => (typeof p?.text === 'string' ? p.text : '')).filter(Boolean).join('\n');
}

const AUDIO_FORMAT: Record<string, string> = {
  'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/webm': 'webm',
  'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'audio/aac': 'aac', 'audio/flac': 'flac',
};

function userContent(parts: Json[]): Json {
  const hasMedia = parts.some((p) => p?.inlineData);
  if (!hasMedia) return partsToText(parts);
  const out: Json[] = [];
  for (const p of parts) {
    if (typeof p?.text === 'string' && p.text) out.push({ type: 'text', text: p.text });
    else if (p?.inlineData?.data) {
      const mime = String(p.inlineData.mimeType || 'application/octet-stream').toLowerCase();
      if (mime.startsWith('audio/')) {
        out.push({ type: 'input_audio', input_audio: { data: p.inlineData.data, format: AUDIO_FORMAT[mime.split(';')[0]] ?? 'wav' } });
      } else {
        out.push({ type: 'image_url', image_url: { url: `data:${mime};base64,${p.inlineData.data}` } });
      }
    }
  }
  return out;
}

/** Dịch thân yêu cầu `generateContent` sang `chat/completions`. */
export function geminiRequestToOpenAi(model: string, body: Json, chatModelOverride?: string): Json | null {
  const tools: Json[] = Array.isArray(body?.tools) ? body.tools : [];
  const webSearch = tools.some((t) => t && ('google_search' in t || 'googleSearch' in t || 'googleSearchRetrieval' in t));

  const messages: Json[] = [];
  const system = partsToText(body?.systemInstruction?.parts);
  if (system) messages.push({ role: 'system', content: system });

  // Gemini ghép lời gọi hàm và kết quả theo tên; OpenAI ghép theo id. Tạo id theo thứ tự, ghép lại bằng hàng đợi theo tên.
  const pending = new Map<string, string[]>();
  let seq = 0;
  for (const content of Array.isArray(body?.contents) ? body.contents : []) {
    const parts: Json[] = Array.isArray(content?.parts) ? content.parts : [];
    const role = content?.role === 'model' ? 'model' : content?.role === 'function' || content?.role === 'tool' ? 'tool' : 'user';
    const calls = parts.filter((p) => p?.functionCall);
    const responses = parts.filter((p) => p?.functionResponse);
    if (role === 'model') {
      const text = partsToText(parts);
      const toolCalls = calls.map((p) => {
        const name = String(p.functionCall.name);
        const id = `call_${++seq}`;
        pending.set(name, [...(pending.get(name) ?? []), id]);
        return { id, type: 'function', function: { name, arguments: JSON.stringify(p.functionCall.args ?? {}) } };
      });
      // Claude từ chối tin nhắn rỗng: bỏ lượt model không có chữ và không gọi hàm.
      if (text || toolCalls.length) messages.push({ role: 'assistant', content: text || null, ...(toolCalls.length ? { tool_calls: toolCalls } : {}) });
      continue;
    }
    if (responses.length) {
      for (const p of responses) {
        const name = String(p.functionResponse.name);
        const queue = pending.get(name) ?? [];
        const id = queue.shift() ?? `call_${++seq}`;
        pending.set(name, queue);
        messages.push({ role: 'tool', tool_call_id: id, content: JSON.stringify(p.functionResponse.response ?? {}) });
      }
      const rest = parts.filter((p) => !p?.functionResponse);
      if (rest.length) messages.push({ role: 'user', content: userContent(rest) });
      continue;
    }
    const userMsg = userContent(parts);
    if (typeof userMsg === 'string' ? userMsg.trim() : userMsg.length) messages.push({ role: 'user', content: userMsg });
  }

  const out: Json = { model: chatModelOverride || `google/${model}`, messages, provider: { data_collection: 'deny' }, usage: { include: true } };
  const gc = body?.generationConfig ?? {};
  if (typeof gc.temperature === 'number') out.temperature = gc.temperature;
  if (typeof gc.topP === 'number') out.top_p = gc.topP;
  if (typeof gc.maxOutputTokens === 'number') out.max_tokens = gc.maxOutputTokens;
  // Suy luận: chỉ bật khi code xin ngân sách suy nghĩ (thinkingBudget > 0); còn lại tắt để rẻ và nhanh.
  // Không trả phần suy nghĩ về (exclude) vì code không dùng tới.
  const budget = Number(gc.thinkingConfig?.thinkingBudget ?? 0);
  // Ngân sách suy luận phải nhỏ hơn max_tokens (Qwen báo lỗi nếu không); Gemini tính cả suy luận vào maxOutputTokens.
  const cap = typeof out.max_tokens === 'number' ? Math.floor(out.max_tokens * 0.6) : budget;
  out.reasoning = budget > 0 ? { max_tokens: Math.max(1, Math.min(budget, cap)), exclude: true } : { enabled: false };
  if (gc.responseSchema) {
    out.response_format = { type: 'json_schema', json_schema: { name: 'output', strict: false, schema: geminiSchemaToJsonSchema(gc.responseSchema) } };
  } else if (gc.responseMimeType === 'application/json') {
    out.response_format = { type: 'json_object' };
  }

  const declarations = tools.flatMap((t) => (Array.isArray(t?.functionDeclarations) ? t.functionDeclarations : []));
  if (declarations.length) {
    out.tools = declarations.map((d: Json) => ({
      type: 'function',
      function: {
        name: d.name,
        ...(d.description ? { description: d.description } : {}),
        parameters: d.parameters ? geminiSchemaToJsonSchema(d.parameters) : { type: 'object', properties: {} },
      },
    }));
    const mode = String(body?.toolConfig?.functionCallingConfig?.mode ?? 'AUTO').toUpperCase();
    const allowed: string[] = body?.toolConfig?.functionCallingConfig?.allowedFunctionNames ?? [];
    if (mode === 'NONE') out.tool_choice = 'none';
    else if (mode === 'ANY') out.tool_choice = allowed.length === 1 ? { type: 'function', function: { name: allowed[0] } } : 'required';
    else out.tool_choice = 'auto';
  }
  // Tìm web của OpenRouter (tính phí theo số kết quả, khoảng 0,01 USD một lần). Bật suy luận thấp ngay từ đầu:
  // Gemini 3.x không cho tắt, lượt bị từ chối phí 1,5 s và lượt gửi lại (tìm web 5–10 s) hết giờ.
  if (webSearch) {
    out.plugins = [{ id: 'web', max_results: 6 }];
    out.reasoning = { effort: 'low', exclude: true };
  }
  return out;
}

// ---------- Dịch phản hồi OpenAI -> Gemini ----------

const FINISH: Record<string, string> = { stop: 'STOP', length: 'MAX_TOKENS', tool_calls: 'STOP', content_filter: 'SAFETY' };

export function openAiResponseToGemini(json: Json, model: string): Json {
  const choice = json?.choices?.[0] ?? {};
  const message = choice?.message ?? {};
  const parts: Json[] = [];
  const text = typeof message.content === 'string' ? message.content : Array.isArray(message.content) ? message.content.map((c: Json) => c?.text ?? '').join('') : '';
  if (text) parts.push({ text });
  for (const call of Array.isArray(message.tool_calls) ? message.tool_calls : []) {
    let args: Json = {};
    try {
      args = call?.function?.arguments ? JSON.parse(call.function.arguments) : {};
    } catch {
      args = {};
    }
    parts.push({ functionCall: { name: call?.function?.name, args } });
  }
  const usage = json?.usage ?? {};
  // Nguồn trích của công cụ tìm web (chỉ https) theo dạng grounding của Gemini.
  const chunks = (Array.isArray(message.annotations) ? message.annotations : [])
    .map((a: Json) => a?.url_citation)
    .filter((c: Json) => c && /^https:\/\//.test(String(c.url ?? '')))
    .map((c: Json) => ({ web: { uri: String(c.url), title: String(c.title ?? '') } }));
  return {
    candidates: [{ content: { role: 'model', parts }, finishReason: FINISH[String(choice?.finish_reason)] ?? 'STOP', index: 0, ...(chunks.length ? { groundingMetadata: { groundingChunks: chunks } } : {}) }],
    usageMetadata: {
      promptTokenCount: Number(usage.prompt_tokens ?? 0) || 0,
      candidatesTokenCount: Number(usage.completion_tokens ?? 0) || 0,
      totalTokenCount: Number(usage.total_tokens ?? 0) || 0,
    },
    modelVersion: model,
  };
}

// ---------- Lớp bọc fetch ----------

const jsonResponse = (status: number, body: Json) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const geminiError = (status: number, message: string) =>
  jsonResponse(status, { error: { code: status, message, status: status === 429 ? 'RESOURCE_EXHAUSTED' : 'UNAVAILABLE' } });

/** OpenRouter trả 402 khi hết tiền nạp: báo như hết hạn mức (429) để code ngắt mạch đúng cách. */
const mapStatus = (status: number) => (status === 402 ? 429 : status);

/** Cộng một lời gọi model không đi qua lớp bọc fetch (VD vòng Agent v2 gọi thẳng OpenRouter) vào bộ đếm của lượt. */
export function recordAiCallUsage(ok: boolean, model: string, usage?: Json): void {
  meterRecord(meterStore.getStore(), ok, model, usage);
}

function meterRecord(meter: AiCallMeter | undefined, ok: boolean, model: string, usage?: Json) {
  if (!meter) return;
  meter.calls += 1;
  if (!ok) meter.failedCalls += 1;
  meter.models.add(model);
  meter.promptTokens += Number(usage?.prompt_tokens ?? 0) || 0;
  meter.completionTokens += Number(usage?.completion_tokens ?? 0) || 0;
  meter.costUsd += Number(usage?.cost ?? 0) || 0;
}

/** `chatModel`: ép mọi lời gọi chat sang một model OpenRouter (VD 'deepseek/deepseek-v4.1-flash'); embeddings giữ nguyên. */
export function createOpenRouterFetch(base: typeof fetch, apiKey: string, opts: { chatModel?: string } = {}): typeof fetch {
  const chatModel = opts.chatModel?.trim() || undefined;
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
    'X-Title': 'FinWeave',
  };
  const bridged = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      return base(input, init);
    }
    if (url.hostname !== GEMINI_HOST) return base(input, init);

    const meter = meterStore.getStore();
    const method = String(init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase();
    const signal = init?.signal ?? undefined;
    const match = url.pathname.match(/\/models\/([^/:]+):(generateContent|embedContent)$/);

    // Danh sách model (chỉ dùng trong script kiểm manifest).
    if (method === 'GET' && /\/models\/?$/.test(url.pathname)) {
      const [chat, emb] = await Promise.all([
        base(`${OPENROUTER_BASE}/models`, { headers, signal }),
        base(`${OPENROUTER_BASE}/embeddings/models`, { headers, signal }),
      ]);
      if (!chat.ok) return geminiError(mapStatus(chat.status), 'OpenRouter models list failed');
      const ids = [...(((await chat.json()) as Json)?.data ?? []), ...((emb.ok ? ((await emb.json()) as Json)?.data : []) ?? [])]
        .map((m: Json) => String(m?.id ?? ''))
        .filter((id) => id.startsWith('google/') && !id.includes(':'));
      return jsonResponse(200, { models: ids.map((id) => ({ name: `models/${id.slice('google/'.length)}` })) });
    }
    if (!match) return geminiError(404, `Endpoint không hỗ trợ qua OpenRouter: ${url.pathname}`);

    const model = decodeURIComponent(match[1]);
    let body: Json = {};
    try {
      body = init?.body ? JSON.parse(String(init.body)) : {};
    } catch {
      return geminiError(400, 'Thân yêu cầu không phải JSON');
    }

    try {
      if (match[2] === 'embedContent') {
        const res = await base(`${OPENROUTER_BASE}/embeddings`, {
          method: 'POST',
          headers,
          signal,
          body: JSON.stringify({
            model: `google/${model}`,
            input: partsToText(body?.content?.parts),
            ...(typeof body?.outputDimensionality === 'number' ? { dimensions: body.outputDimensionality } : {}),
          }),
        });
        const json: Json = res.ok ? await res.json() : null;
        const values = json?.data?.[0]?.embedding;
        meterRecord(meter, Array.isArray(values), model, json?.usage);
        if (!Array.isArray(values)) return geminiError(mapStatus(res.ok ? 502 : res.status), 'OpenRouter embeddings failed');
        return jsonResponse(200, { embedding: { values } });
      }

      const translated = geminiRequestToOpenAi(model, body, chatModel);
      if (!translated) {
        // google_search không có trên OpenRouter. 503 để code chuyển sang nguồn dự phòng.
        return geminiError(503, 'google_search grounding is not available through OpenRouter');
      }
      const target = String(translated.model);
      if (reasoningMandatory.has(target) && translated.reasoning?.enabled === false) translated.reasoning = MIN_REASONING;
      const send = () => base(`${OPENROUTER_BASE}/chat/completions`, { method: 'POST', headers, signal, body: JSON.stringify(translated) });
      let res = await send();
      let errorText = res.ok ? '' : await res.text().catch(() => '');
      // Một số model (VD Gemini 3.x) không cho tắt suy luận: nhớ lại và gửi lại với mức suy luận thấp nhất.
      if (res.status === 400 && /reasoning is mandatory/i.test(errorText) && translated.reasoning?.enabled === false) {
        reasoningMandatory.add(target);
        translated.reasoning = MIN_REASONING;
        res = await send();
        errorText = res.ok ? '' : await res.text().catch(() => '');
      }
      if (!res.ok) {
        meterRecord(meter, false, chatModel ?? model);
        return geminiError(mapStatus(res.status), `OpenRouter ${res.status}: ${openRouterErrorDetail(errorText)}`);
      }
      const json: Json = await res.json();
      // OpenRouter có thể trả 200 kèm lỗi của nhà cung cấp bên dưới.
      if (json?.error || !json?.choices?.length) {
        meterRecord(meter, false, chatModel ?? model);
        const code = Number(json?.error?.code);
        return geminiError(mapStatus(Number.isInteger(code) && code >= 400 ? code : 502), String(json?.error?.message ?? 'Không có câu trả lời'));
      }
      meterRecord(meter, true, String(json?.model ?? chatModel ?? model), json?.usage);
      return jsonResponse(200, openAiResponseToGemini(json, model));
    } catch (error) {
      meterRecord(meter, false, model);
      throw error;
    }
  };
  return bridged as typeof fetch;
}

let installed = false;

/** Model đã báo "Reasoning is mandatory" (nhớ trong tiến trình để khỏi tốn một lần gọi hỏng mỗi lượt). */
const reasoningMandatory = new Set<string>();
const MIN_REASONING = { effort: 'low', exclude: true };

/** Rút thông báo lỗi thật của nhà cung cấp (nằm trong error.metadata.raw) để log đọc được, tối đa 400 ký tự. */
export function openRouterErrorDetail(text: string): string {
  try {
    const j = JSON.parse(text);
    const raw = j?.error?.metadata?.raw;
    let inner = '';
    if (typeof raw === 'string') {
      try {
        const r = JSON.parse(raw);
        inner = String(r?.error?.message ?? r?.message ?? raw);
      } catch {
        inner = raw;
      }
    }
    return [j?.error?.message, inner].filter(Boolean).join(' | ').slice(0, 400);
  } catch {
    return text.slice(0, 400);
  }
}

/** Gọi một lần khi khởi động. Không có OPENROUTER_API_KEY thì không làm gì. */
export function installOpenRouterBridge(env: NodeJS.ProcessEnv = process.env): boolean {
  const key = env.OPENROUTER_API_KEY?.trim();
  if (!key || installed) return installed;
  globalThis.fetch = createOpenRouterFetch(globalThis.fetch.bind(globalThis), key, { chatModel: env.OPENROUTER_MODEL });
  installed = true;
  return true;
}
