// Chẩn đoán: thử từng model trong chuỗi 'chat' với ba kiểu yêu cầu Trợ lý dùng (chỉ chữ, có khai báo tool, có Google Search).
// Chỉ in model, mã HTTP và lời báo lỗi của Gemini; không in khóa.
// Chạy: node scripts/diagnose-gemini.ts   (cần GEMINI_API_KEY trong biến môi trường hoặc trong ../../finweave/.env)
import { readFileSync, existsSync } from 'node:fs';
import { getModelChain } from '../src/runtime/model-manifest.ts';
import { REACT_TOOL_DECLARATIONS, GEMINI_FUNCTION_DECLARATIONS } from '../src/runtime/ai-function-calling.ts';

if (!process.env.GEMINI_API_KEY) {
  const envFile = new URL('../../../finweave/.env', import.meta.url);
  if (existsSync(envFile)) {
    for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
      const m = /^\s*GEMINI_API_KEY\s*=\s*(.*)$/.exec(line);
      if (m) process.env.GEMINI_API_KEY = m[1].trim().replace(/^["']|["']$/g, '');
    }
  }
}
const key = process.env.GEMINI_API_KEY?.trim();
if (!key) throw Error('GEMINI_API_KEY not found');

const text = { role: 'user', parts: [{ text: 'chào bạn' }] };
const cases: Record<string, unknown> = {
  text: { contents: [text], generationConfig: { maxOutputTokens: 50 } },
  react_tools: { contents: [text], tools: [{ functionDeclarations: REACT_TOOL_DECLARATIONS }], generationConfig: { maxOutputTokens: 50 } },
  react_tools_thinking: {
    contents: [text],
    tools: [{ functionDeclarations: REACT_TOOL_DECLARATIONS }],
    generationConfig: { maxOutputTokens: 200, thinkingConfig: { thinkingBudget: 1024, includeThoughts: true } },
  },
  fn_tools: { contents: [text], tools: [{ functionDeclarations: GEMINI_FUNCTION_DECLARATIONS }], generationConfig: { maxOutputTokens: 50 } },
  google_search: { contents: [{ role: 'user', parts: [{ text: 'giá vàng SJC hôm nay' }] }], tools: [{ google_search: {} }], generationConfig: { maxOutputTokens: 100 } },
};
for (const model of getModelChain('chat')) {
  for (const [name, body] of Object.entries(cases)) {
    const t0 = Date.now();
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15000),
      });
      const j: any = await r.json().catch(() => null);
      const msg = r.ok ? 'ok' : String(j?.error?.message ?? '').slice(0, 220);
      console.log(`${model.padEnd(24)} ${name.padEnd(22)} ${r.status} ${Date.now() - t0}ms ${msg}`);
    } catch (e: any) {
      console.log(`${model.padEnd(24)} ${name.padEnd(22)} ERR ${Date.now() - t0}ms ${e?.name}`);
    }
  }
}
