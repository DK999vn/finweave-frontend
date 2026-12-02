// Nhà cung cấp AI dự phòng tùy chọn (chỉ kích hoạt khi có khóa môi trường tương ứng; không có khóa thì bỏ qua ngay).
// Không gửi PII (email, số điện thoại, mã tài khoản) ra ngoài — caller phải che bằng ai-pii-shield trước khi gọi.

export interface GroqChatFallbackResult {
  text: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
}

export interface TavilySearchResultItem {
  title: string;
  url: string;
  snippet: string;
}

export interface TavilySearchResult {
  answer: string | null;
  results: TavilySearchResultItem[];
}

export async function callGroqChatFallback(opts: {
  systemPrompt: string;
  userPrompt: string;
  timeoutMs?: number;
  fetcher?: typeof fetch;
}): Promise<GroqChatFallbackResult | null> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) return null;
  const model = process.env.GROQ_CHAT_MODEL?.trim() || 'llama-3.3-70b-versatile';
  const trimmedSystem = opts.systemPrompt.slice(0, 1200);
  const trimmedUser = opts.userPrompt.slice(0, 2800);
  try {
    const res = await (opts.fetcher ?? fetch)('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: trimmedSystem },
          { role: 'user', content: trimmedUser },
        ],
        temperature: 0.2,
        max_tokens: 550,
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 6000),
    });
    if (!res.ok) return null;
    const json: any = await res.json();
    const text = String(json?.choices?.[0]?.message?.content ?? '').trim();
    if (!text) return null;
    return {
      text,
      model: String(json?.model ?? model),
      promptTokens: Math.max(0, Number(json?.usage?.prompt_tokens ?? 0) || 0),
      completionTokens: Math.max(0, Number(json?.usage?.completion_tokens ?? 0) || 0),
    };
  } catch {
    return null;
  }
}

export async function searchTavilyWeb(opts: {
  query: string;
  maxResults?: number;
  timeoutMs?: number;
  fetcher?: typeof fetch;
}): Promise<TavilySearchResult | null> {
  const apiKey = process.env.TAVILY_API_KEY?.trim();
  if (!apiKey) return null;
  const cleanQuery = opts.query.replace(/\s+/g, ' ').trim().slice(0, 320);
  if (!cleanQuery) return null;
  try {
    const res = await (opts.fetcher ?? fetch)('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: apiKey,
        query: cleanQuery,
        search_depth: 'basic',
        include_answer: true,
        max_results: Math.min(8, Math.max(1, opts.maxResults ?? 5)),
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 5000),
    });
    if (!res.ok) return null;
    const json: any = await res.json();
    const rawResults = Array.isArray(json?.results) ? json.results : [];
    const results: TavilySearchResultItem[] = [];
    for (const item of rawResults) {
      const url = String(item?.url ?? '').trim();
      const title = String(item?.title ?? '').trim();
      if (!/^https?:\/\//i.test(url) || !title) continue;
      results.push({
        title: title.slice(0, 140),
        url,
        snippet: String(item?.content ?? '').replace(/\s+/g, ' ').trim().slice(0, 360),
      });
    }
    const answer = typeof json?.answer === 'string' && json.answer.trim() ? json.answer.trim() : null;
    if (!answer && !results.length) return null;
    return { answer, results };
  } catch {
    return null;
  }
}
