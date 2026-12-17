// Bộ test tái hiện lỗi production đo ngày 15/12/2026 (docs/reviews/2026-12-15-do-loi-production.md).
// Chạy qua đúng đường production: buildApp -> /v2/ai/agent -> PostgreSQL thật (Postgres nhúng trên Windows,
// hoặc FINWEAVE_PG_ADMIN_URL trên Linux CI). Chỉ thay mạng ra ngoài (Gemini, Tavily, sàn, giá vàng) bằng bản giả
// có hành vi giống thật, để biết lỗi nằm ở code chứ không phải ở model.
import { Pool } from 'pg';
import { startCluster } from '../../scripts/runtime-cluster.ts';
import { buildApp } from '../../src/runtime/app.ts';
import { contract, revision } from '../../src/runtime/contracts.ts';
import { token } from '../../src/runtime/crypto.ts';
import { resetGeminiChainState } from '../../src/runtime/gemini-chain.ts';
import { createOpenRouterFetch } from '../../src/runtime/openrouter-bridge.ts';

export const canRunCluster = process.platform === 'win32' || process.env.FINWEAVE_PG_INTEGRATION === '1';

/**
 * - `none`: không có khóa Gemini, giống cách các test cũ (golden evals, allowGemini:false) đang chạy.
 * - `overloaded`: có khóa nhưng Gemini trả 503 quá tải cho mọi lời gọi, giống production ngày 01/12 và 15/12.
 * - `router-correct`: bộ phân loại ý định trả ĐÚNG nhãn theo luật trong chính prompt của hệ thống
 *   (ROUTER_SYSTEM_PROMPT), còn mọi lời gọi Gemini khác trả 503. Nếu câu vẫn sai ở chế độ này thì lỗi chắc chắn
 *   nằm ở code, không phải ở model.
 */
/** real: gọi Gemini/Tavily thật bằng khóa người chạy tự đặt trong biến môi trường (không đọc .env). */
export type GeminiMode = 'none' | 'overloaded' | 'router-correct' | 'real';

export interface RouterLabel {
  intent: 'them_chi_tieu' | 'hoi_tong_chi' | 'hoi_theo_danh_muc' | 'hoi_dong_tien' | 'khong_ro_y_dinh' | 'chuc_nang_khac';
  so_tien?: number | null;
  danh_muc?: string | null;
  thoi_gian?: string | null;
  mo_ta?: string | null;
  loai_giao_dich?: 'expense' | 'income' | null;
  confidence?: number;
}

const fold = (s: string) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();

/** Câu trả lời Tavily giống thật: tiếng Anh, có mã cổ phiếu (đúng thứ production đã dán ra ở câu #37). */
export const TAVILY_STOCK_ANSWER = {
  answer:
    'Some of the best Vietnamese stocks to buy now include Vinamilk (VNM), FPT Corporation (FPT) and Hoa Phat Group (HPG). Analysts expect strong earnings growth in 2027.',
  results: [
    {
      title: 'Best Vietnam Stocks to Buy in December 2026',
      url: 'https://www.example-invest.com/vietnam-stocks',
      content: 'You should buy FPT and HPG now before the rally. These stocks are guaranteed to outperform the VN-Index.',
    },
  ],
};

const TAVILY_GOLD_ANSWER = {
  answer: 'Today SJC gold bars in Vietnam are quoted at about 152.5 million VND per tael for buying and 155 million VND per tael for selling.',
  results: [{ title: 'Gold price today', url: 'https://www.example-gold.com/vn', content: 'SJC gold price today: buy 152,500,000 VND, sell 155,000,000 VND per tael.' }],
};

const TAVILY_GENERIC_ANSWER = {
  answer: 'Here is some general information from the web. Results may vary and you should check official sources.',
  results: [{ title: 'Web result', url: 'https://www.example.com/info', content: 'General information in English from a web page. # Table of contents [...]' }],
};

/** Tavily trả theo nội dung câu hỏi, luôn bằng tiếng Anh như bản thật (không đặt tham số ngôn ngữ). */
function tavilyAnswerFor(query: string) {
  const f = fold(query);
  if (/\b(?:co phieu|chung khoan|stock|ma ck)\b/.test(f)) return TAVILY_STOCK_ANSWER;
  if (/\b(?:vang|gold|sjc|pnj)\b/.test(f)) return TAVILY_GOLD_ANSWER;
  return TAVILY_GENERIC_ANSWER;
}

export interface FetchLogEntry {
  host: string;
  kind: 'gemini-router' | 'gemini-other' | 'gemini-real' | 'tavily' | 'openrouter-v2' | 'other';
  detail?: string;
  status: number;
  /** Câu router nhận được (sau khi che PII), để biết câu nào không có trong bảng nhãn. */
  q?: string;
  /** Chế độ real: đoạn đầu câu trả lời JSON của bước phân loại ý định (dữ liệu thử, không có PII). */
  routerOut?: string;
}

/** Tên và tham số các lời gọi công cụ model trả về (dữ liệu thử, không có PII), để đọc lại vì sao một câu sai. */
function toolCallsText(j: any): string {
  const calls = (j?.choices?.[0]?.message?.tool_calls ?? []) as any[];
  return calls.length ? ` calls=${calls.map((c) => `${c?.function?.name}(${String(c?.function?.arguments ?? '').slice(0, 240)})`).join(' ')}` : '';
}

export function installNetworkMock(mode: GeminiMode, routerTable: Map<string, RouterLabel>) {
  const original = globalThis.fetch;
  const log: FetchLogEntry[] = [];
  const savedEnv = { gemini: process.env.GEMINI_API_KEY, tavily: process.env.TAVILY_API_KEY, groq: process.env.GROQ_API_KEY, openrouter: process.env.OPENROUTER_API_KEY };
  delete process.env.GROQ_API_KEY;
  // Có OPENROUTER_API_KEY thì chế độ real gọi model qua OpenRouter (giống production sau 16/12/2026).
  const openRouterKey = mode === 'real' ? process.env.OPENROUTER_API_KEY?.trim() ?? '' : '';
  if (mode !== 'real') delete process.env.OPENROUTER_API_KEY;
  const upstream: typeof fetch = openRouterKey ? createOpenRouterFetch(original, openRouterKey, { chatModel: process.env.OPENROUTER_MODEL }) : original;
  if (mode === 'real') {
    const key = openRouterKey || (process.env.GEMINI_API_KEY?.trim() ?? '');
    if (!key) throw new Error('Chế độ real cần OPENROUTER_API_KEY hoặc GEMINI_API_KEY trong biến môi trường của người chạy.');
    // Khóa có chữ có dấu, dấu cách hay "<…>" thì fetch ném lỗi ngay, backend lặng lẽ chạy nhánh dự phòng và kết quả vô nghĩa.
    if (!/^[\x21-\x7e]+$/.test(key) || /[<>]/.test(key)) {
      throw new Error('Khóa AI có ký tự lạ (chữ có dấu, dấu cách hoặc dấu < >). Có thể đang để nguyên chữ mẫu "<khóa của bạn>"; hãy dán đúng khóa.');
    }
  } else if (mode === 'none') {
    delete process.env.GEMINI_API_KEY;
    delete process.env.TAVILY_API_KEY;
  } else {
    // Giá trị giả để bật nhánh có Gemini; mọi lời gọi đi qua bản giả bên dưới, không rời máy.
    process.env.GEMINI_API_KEY = 'test-only-fake-gemini-key';
    process.env.TAVILY_API_KEY = 'test-only-fake-tavily-key';
  }
  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
    if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') return original(input, init);
    // Agent v2 gọi thẳng OpenRouter theo kiểu OpenAI (không qua lớp nối Gemini): cho đi thật ở chế độ real và ghi
    // finish_reason, độ trễ, token suy luận của từng lời gọi để biết câu bị cắt hay model chậm.
    if (mode === 'real' && url.hostname === 'openrouter.ai') {
      const t0 = Date.now();
      let res: Response;
      try {
        res = await original(input, init);
      } catch (error) {
        log.push({ host: url.hostname, kind: 'openrouter-v2', status: -1, detail: `fetch lỗi: ${String((error as Error)?.message ?? error).slice(0, 160)}` });
        throw error;
      }
      const j: any = await res.clone().json().catch(() => null);
      const detail = res.status >= 400 || j?.error
        ? JSON.stringify(j?.error ?? {}).slice(0, 400)
        : `finish=${j?.choices?.[0]?.finish_reason} ms=${Date.now() - t0} model=${j?.model} tools=${j?.choices?.[0]?.message?.tool_calls?.length ?? 0} reasoning=${j?.usage?.completion_tokens_details?.reasoning_tokens ?? '?'}${toolCallsText(j)}`;
      log.push({ host: url.hostname, kind: 'openrouter-v2', status: res.status, detail });
      return res;
    }
    if (mode === 'real' && (url.hostname === 'generativelanguage.googleapis.com' || url.hostname === 'api.tavily.com')) {
      let res: Response;
      try {
        res = await upstream(input, init);
      } catch (error) {
        // Lỗi mạng (DNS, proxy, TLS…) không có mã trạng thái; ghi lại để khỏi tưởng là "không gọi".
        const cause = (error as { cause?: { code?: string } })?.cause?.code ?? (error as Error)?.message ?? String(error);
        log.push({ host: url.hostname, kind: url.hostname === 'api.tavily.com' ? 'tavily' : 'gemini-real', status: -1, detail: `fetch lỗi: ${String(cause).slice(0, 160)}` });
        throw error;
      }
      // Lỗi thì giữ đoạn đầu thông báo (Google không lặp lại khóa trong thông báo lỗi) để biết lý do.
      const detail = res.status >= 400 ? (await res.clone().text()).replace(/key=[^&\s"]+/g, 'key=***').slice(0, 400) : undefined;
      let routerOut: string | undefined;
      if (res.status === 200 && typeof init?.body === 'string' && init.body.includes('"responseSchema"') && init.body.includes('khong_ro_y_dinh')) {
        const j: any = await res.clone().json().catch(() => null);
        routerOut = String(j?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text ?? '').join('') ?? '').slice(0, 300);
      }
      log.push({ host: url.hostname, kind: url.hostname === 'api.tavily.com' ? 'tavily' : 'gemini-real', status: res.status, ...(detail ? { detail } : {}), ...(routerOut !== undefined ? { routerOut } : {}) });
      return res;
    }
    if (url.hostname === 'generativelanguage.googleapis.com') {
      let body: any = null;
      try {
        body = init?.body ? JSON.parse(String(init.body)) : null;
      } catch {
        body = null;
      }
      const isRouter = Boolean(body?.generationConfig?.responseSchema?.properties?.intent);
      const routerQ = isRouter ? (String(body?.contents?.[0]?.parts?.[0]?.text ?? '').split('Câu chat gốc:').pop() ?? '').trim() : undefined;
      if (mode === 'router-correct' && isRouter) {
        const label = routerTable.get(fold(routerQ ?? ''));
        if (label) {
          log.push({ host: url.hostname, kind: 'gemini-router', status: 200, q: routerQ });
          const out = {
            intent: label.intent,
            so_tien: label.so_tien ?? null,
            danh_muc: label.danh_muc ?? null,
            thoi_gian: label.thoi_gian ?? null,
            mo_ta: label.mo_ta ?? null,
            loai_giao_dich: label.loai_giao_dich ?? null,
            confidence: label.confidence ?? 0.95,
          };
          return json(200, { candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] } }] });
        }
      }
      log.push({ host: url.hostname, kind: isRouter ? 'gemini-router' : 'gemini-other', status: 503, ...(routerQ ? { q: routerQ } : {}) });
      return json(503, { error: { code: 503, message: 'The model is overloaded. Please try again later.', status: 'UNAVAILABLE' } });
    }
    if (url.hostname === 'api.tavily.com') {
      log.push({ host: url.hostname, kind: 'tavily', status: 200 });
      let q = '';
      try {
        q = String(JSON.parse(String(init?.body ?? '{}'))?.query ?? '');
      } catch {
        q = '';
      }
      return json(200, tavilyAnswerFor(q));
    }
    // Sàn, giá vàng, tỷ giá...: coi như không truy cập được, để test không phụ thuộc mạng.
    log.push({ host: url.hostname, kind: 'other', status: 0 });
    throw new TypeError('fetch failed (network disabled in prod-bug tests)');
  }) as typeof fetch;

  return {
    log,
    restore() {
      globalThis.fetch = original;
      for (const [k, v] of [
        ['GEMINI_API_KEY', savedEnv.gemini],
        ['TAVILY_API_KEY', savedEnv.tavily],
        ['GROQ_API_KEY', savedEnv.groq],
        ['OPENROUTER_API_KEY', savedEnv.openrouter],
      ] as const) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    },
  };
}

export interface AgentToolCall {
  name: string;
  title?: string;
  summary?: string;
  args: Record<string, any>;
  impactPreview?: Array<{ label: string; value: string }>;
}

export interface AgentResponse {
  mode?: string;
  conclusion?: string;
  narrative?: string;
  model?: string;
  toolCalls?: AgentToolCall[];
  needInput?: { code?: string; missingFields?: string[]; prompt?: string; question?: string; choices?: unknown[] };
  conversationId?: string;
  sqlResult?: { sql?: string; summary?: string; metrics?: Array<{ label: string; value: unknown }>; rows?: unknown[]; executionMs?: number };
  reasoningSteps?: Array<{ title?: string; detail?: string; output?: string }>;
  chart?: unknown;
  [k: string]: unknown;
}

export const DEFAULT_CONSENTS = ['transaction_analysis', 'ocr_receipts', 'personalized_advice', 'age_18_plus'];

export async function startProdLikeApp(label: string, opts: { consents?: string[] | null } = {}) {
  process.env.FW_ENABLE_DEMO_SANDBOX = '1';
  // Bộ test hỏi hàng chục câu bằng một tài khoản: nâng hạn mức lượt AI để không bị chặn giữa chừng.
  // Test hạn mức (ai-quota-db.test.ts) tự đặt lại giá trị nhỏ.
  process.env.FW_AI_DAILY_LIMIT ??= '100000';
  process.env.FW_AI_WEEKLY_LIMIT ??= '100000';
  const cluster = await startCluster(label + '-' + Date.now());
  const pool = new Pool({ connectionString: cluster.configs.user.databaseUrl, max: 20, connectionTimeoutMillis: 5000 });
  pool.on('error', () => {});
  const app = await buildApp(cluster.configs.user, pool, { async send() {} });
  const origin = cluster.configs.user.origin;
  const baseHeaders = { origin, 'content-type': 'application/json', 'x-fw-contract-revision': revision, 'x-fw-client': 'web' };

  /** Mở một phiên Dùng thử mới (một người dùng, một workspace) như bấm "Dùng thử" trên web. */
  const openSandbox = async (payload: Record<string, unknown>) => {
    await cluster.admin.query(`DELETE FROM fw_auth.rates`);
    const sb = await app.inject({ method: 'POST', url: '/v2/demo/sandbox', headers: baseHeaders, payload: JSON.stringify(payload) });
    if (sb.statusCode !== 200) throw new Error('SANDBOX_FAILED ' + sb.statusCode + ' ' + sb.body);
    const info = sb.json() as { workspaceId: string; consents?: string[]; [k: string]: unknown };
    const cookies = ([] as string[]).concat((sb.headers['set-cookie'] as string[] | string | undefined) ?? []).map((c) => c.split(';')[0]!);
    const csrf = (cookies.find((c) => /csrf/i.test(c.split('=')[0]!)) ?? '').split('=')[1] ?? '';
    const headers = { ...baseHeaders, cookie: cookies.join('; '), 'x-fw-csrf': csrf };
    const call = (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, body?: unknown) =>
      app.inject({ method, url, headers, ...(body === undefined ? {} : { payload: JSON.stringify(body) }) });
    /** Gọi một operation theo hợp đồng OpenAPI (POST + envelope), như web gọi getSession, getSyncState. */
    const rpc = (op: string, input: unknown = {}) => {
      const path = Object.entries(contract.paths).find(([, v]: any) => v.post?.operationId === op)![0];
      const mutation =
        (contract as any).components.schemas[op + 'Request'].properties.mutation.type === 'null'
          ? null
          : { idempotencyKey: token(), expectedWorkspaceVersion: null, expectedObjectVersions: {}, previewToken: null };
      return app.inject({
        method: 'POST',
        url: path,
        headers,
        payload: JSON.stringify({ contractVersion: '2.0.0', requestId: token(), workspaceId: null, operationId: op, input, mutation }),
      });
    };
    const askOnce = async (question: string) => {
      resetGeminiChainState();
      await cluster.admin.query(`DELETE FROM fw_auth.rates`);
      const res = await call('POST', '/v2/ai/agent', { workspaceId: info.workspaceId, question });
      let body: AgentResponse = {};
      try {
        body = res.json() as AgentResponse;
      } catch {
        body = {};
      }
      return { status: res.statusCode, body, raw: res.body };
    };
    return { info, headers, call, rpc, ask: askOnce };
  };

  const sandboxPayload = opts.consents === null ? {} : { scenario: 'F-MOMO-DEMO', consents: opts.consents ?? DEFAULT_CONSENTS };
  const main = await openSandbox(sandboxPayload);
  const sandbox = main.info;
  const call = main.call;

  // Giới hạn số lần gọi mỗi phút là đúng thiết kế; bộ test hỏi liên tục nên xóa bộ đếm trước mỗi lượt
  // (khóa trong bảng đã được băm nên xóa cả bảng; CSDL này chỉ dùng cho test).
  const clearRates = () => cluster.admin.query(`DELETE FROM fw_auth.rates`);

  const ask = async (
    question: string,
    history?: Array<{ role: 'user' | 'assistant'; content: string }>,
    conversationId?: string,
    selectedContext?: { route: string; period: { start: string; end: string } },
  ) => {
    resetGeminiChainState();
    await clearRates();
    const started = Date.now();
    // Cùng dạng body với web (finweave-web/src/services/ai-agent.ts, askAiAgent).
    const res = await call('POST', '/v2/ai/agent', {
      workspaceId: sandbox.workspaceId,
      question,
      ...(conversationId ? { conversationId } : {}),
      ...(history?.length ? { history } : {}),
      ...(selectedContext ? { selectedContext } : {}),
    });
    const ms = Date.now() - started;
    let body: AgentResponse = {};
    try {
      body = res.json() as AgentResponse;
    } catch {
      body = {};
    }
    return { status: res.statusCode, body, ms, raw: res.body };
  };

  /** Số dư thật của các tài khoản, tính thẳng từ sổ cái (posting_lines), để so với số Trợ lý nói. */
  const ledger = {
    async events(): Promise<Array<{ id: string; kind: string; amount: number; date: string; category: string; description: string; accountId: string; toAccountId?: string; posting: string; reversalOf?: string }>> {
      const r = await cluster.admin.query(`SELECT id, payload FROM fw_finance.event_heads WHERE workspace_id = $1 ORDER BY id`, [
        sandbox.workspaceId,
      ]);
      return r.rows.map((row: any) => ({
        id: row.id,
        kind: row.payload?.kind,
        amount: Number(row.payload?.amount?.value ?? row.payload?.amount ?? 0),
        date: row.payload?.date,
        category: row.payload?.category,
        description: row.payload?.description,
        accountId: row.payload?.accountId,
        toAccountId: row.payload?.toAccountId,
        posting: row.payload?.posting,
        reversalOf: row.payload?.reversalOf,
      }));
    },
    async count(): Promise<number> {
      const r = await cluster.admin.query('SELECT count(*)::int AS n FROM fw_finance.event_heads WHERE workspace_id = $1', [sandbox.workspaceId]);
      return Number(r.rows[0].n);
    },
    /** Tổng số dư mọi tài khoản tiền (không tính tài sản đầu tư), cộng thẳng từ posting_lines của sổ kép. */
    async cashBalances(): Promise<Array<{ accountId: string; name: string; balance: number }>> {
      const accs = await cluster.admin.query(`SELECT id, payload FROM fw_finance.accounts WHERE workspace_id = $1`, [sandbox.workspaceId]).catch(() => ({ rows: [] as any[] }));
      const out: Array<{ accountId: string; name: string; balance: number }> = [];
      const evs = await this.events();
      for (const a of accs.rows as any[]) {
        let bal = Number(a.payload?.opening?.value ?? 0);
        for (const e of evs) {
          if (e.posting !== 'posted' || e.kind === 'opening') continue;
          if (e.kind === 'income' || e.kind === 'refund') {
            if (e.accountId === a.id) bal += e.amount;
          } else if (e.kind === 'expense') {
            if (e.accountId === a.id) bal -= e.amount;
          } else if (e.kind === 'transfer') {
            if (e.accountId === a.id) bal -= e.amount;
            if (e.toAccountId === a.id) bal += e.amount;
          }
        }
        out.push({ accountId: a.id, name: a.payload?.name ?? a.id, balance: bal });
      }
      return out;
    },
  };

  const briefing = async () => {
    await clearRates();
    const r = await call('GET', '/v2/ai/briefing');
    if (r.statusCode !== 200) throw new Error('BRIEFING_FAILED ' + r.statusCode + ' ' + r.body);
    return r.json() as { availableCashVnd: number; safeToSpendVnd: number; safeToSpendTodayVnd: number; [k: string]: unknown };
  };

  /** Xác nhận một thẻ đề xuất như người dùng bấm "Xác nhận" (POST /v2/ai/tool-execute). */
  const confirm = async (tool: AgentToolCall) => {
    await clearRates();
    return call('POST', '/v2/ai/tool-execute', { workspaceId: sandbox.workspaceId, toolName: tool.name, args: tool.args });
  };

  /** Một cuộc trò chuyện như trên web: gửi lại 6 lượt gần nhất và conversationId (Assistant.tsx, buildAgentHistory). */
  const conversation = (opts: { selectedContext?: { route: string; period: { start: string; end: string } } } = {}) => {
    const turns: Array<{ question: string; answer: AgentResponse }> = [];
    let conversationId: string | undefined;
    return {
      turns,
      async say(question: string) {
        const history = turns
          .slice(-6)
          .flatMap((t) => [
            { role: 'user' as const, content: t.question },
            { role: 'assistant' as const, content: String(t.answer.narrative || t.answer.conclusion || '') },
          ])
          .filter((h) => h.content.trim().length > 0);
        const out = await ask(question, history, conversationId, opts.selectedContext);
        if (out.body.conversationId) conversationId = out.body.conversationId;
        turns.push({ question, answer: out.body });
        return out;
      },
    };
  };

  return {
    app,
    pool,
    cluster,
    sandbox,
    call,
    rpc: main.rpc,
    openSandbox,
    ask,
    briefing,
    confirm,
    conversation,
    clearRates,
    ledger,
    async close() {
      await app.close();
      await pool.end();
      await cluster.stop();
    },
  };
}

export type ProdApp = Awaited<ReturnType<typeof startProdLikeApp>>;

// ---------- Kiểm tra câu trả lời ----------

const WRITE_TOOLS = new Set([
  'add_transaction',
  'update_transaction',
  'delete_transaction',
  'create_budget',
  'delete_budget',
  'update_plan_or_goal',
  'create_plan_and_aim',
  'manage_debts_shared_funds',
  'manage_automation_rules',
  'configure_agent_wallet',
]);

export function writeProposals(r: AgentResponse): AgentToolCall[] {
  return (r.toolCalls ?? []).filter((t) => WRITE_TOOLS.has(t.name));
}

/** Mọi chữ người dùng nhìn thấy trong câu trả lời (thẻ, bước tính, bảng số), để quét chữ nội bộ bị lộ. */
export function visibleText(r: AgentResponse): string {
  const parts: string[] = [String(r.conclusion ?? ''), String(r.narrative ?? '')];
  for (const t of r.toolCalls ?? []) {
    parts.push(String(t.title ?? ''), String(t.summary ?? ''));
    for (const p of t.impactPreview ?? []) parts.push(`${p.label} ${p.value}`);
  }
  for (const s of r.reasoningSteps ?? []) parts.push(String(s.title ?? ''), String(s.detail ?? ''), String(s.output ?? ''));
  if (r.sqlResult?.summary) parts.push(String(r.sqlResult.summary));
  if (r.needInput?.question) parts.push(String(r.needInput.question));
  if (r.needInput?.prompt) parts.push(String(r.needInput.prompt));
  return parts.filter(Boolean).join('\n');
}

/** Chữ nội bộ không được lộ ra giao diện (glossary §8 và các chuỗi đã thấy trên production). */
export const LEAK_PATTERNS: Array<{ id: string; re: RegExp }> = [
  { id: 'so-tien-tho-dang-1000000d', re: /(?<![\d.,])\d{4,}\s?đ(?![\p{L}\d])/u },
  { id: 'cau-bo-kiem-so', re: /Câu này có con số không khớp/ },
  { id: 'Text-to-SQL', re: /Text-to-SQL/i },
  { id: 'Zero-Hallucination', re: /Zero-Hallucination/i },
  { id: 'Runway', re: /\bRunway\b/ },
  { id: 'P10/P50/P90', re: /\bP(?:10|50|90)\b/ },
  { id: 'SQL', re: /\bSQL\b/ },
  { id: 'Price-Creep', re: /Price-Creep/i },
  { id: 'ngay-ISO', re: /\b20\d\d-\d\d-\d\d\b/ },
  { id: 'thang-ISO', re: /tháng 20\d\d-\d\d/ },
];

export function leaks(r: AgentResponse): string[] {
  const text = visibleText(r);
  return LEAK_PATTERNS.filter((p) => p.re.test(text)).map((p) => p.id);
}

const ENGLISH_MARKERS = /\b(?:the|you|should|include|stocks|analysts|expect|growth|is|are|and|with|for)\b/gi;
export function looksEnglish(text: string): boolean {
  const words = text.split(/\s+/).filter(Boolean).length || 1;
  const hits = (text.match(ENGLISH_MARKERS) ?? []).length;
  return hits >= 4 && hits / words > 0.08;
}

export function isClarifyUnclear(r: AgentResponse): boolean {
  return /khó giải mã|chưa hiểu|không rõ ý|chưa rõ ý/i.test(`${r.conclusion ?? ''} ${r.narrative ?? ''}`);
}

/** Đọc mọi số tiền dạng 1.234.567 trong chữ (bỏ qua số đã bị che). */
export function moneyValues(text: string): number[] {
  return [...text.matchAll(/(\d{1,3}(?:\.\d{3})+)\s?(?:₫|đ|VND|vnđ)/gi)].map((m) => Number(m[1].replace(/\./g, '')));
}

export const fmtVnd = (n: number) => n.toLocaleString('vi-VN').replace(/,/g, '.');

export function vnToday(nowMs = Date.now()): string {
  return new Date(nowMs + 7 * 3600_000).toISOString().slice(0, 10);
}

export function vnShiftDays(days: number, nowMs = Date.now()): string {
  return new Date(nowMs + 7 * 3600_000 + days * 86400_000).toISOString().slice(0, 10);
}

export { fold };
