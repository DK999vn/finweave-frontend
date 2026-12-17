// Agent v2: một vòng model-gọi-công-cụ đọc mọi lượt (thay cho chuỗi regex + bộ phân loại 16 nhãn + ReAct của bản cũ).
// Code giữ: cổng chặn cứng trước model, số tiền trong công cụ, kiểm câu trả lời sau model, thẻ chờ Xác nhận.
// Trả null khi model không dùng được: lớp gọi chuyển sang luồng cũ (có các bộ trả lời tất định) thay vì báo lỗi.
import type { AiAgentResponse, ChatHistoryTurn, ReasoningStep } from '../ai-function-calling.ts';
import { sanitizePiiForLlm } from '../ai-guardrails.ts';
import { fmtVnd, isThirdPartyTransferRequest, tryBuildThirdPartyTransferRefusal } from '../ai-routing-helpers.ts';
import { tryBuildStockPickRefusalResponse } from '../ai-safety-fallback.ts';
import { tryHandleWebSafetyFastpath } from '../ai-web-safety.ts';
import type { PaymentPerkRule } from '../shopping-decision.ts';
import { newArtifacts, type ToolArtifacts } from './artifacts.ts';
import { callAgentModel, isAgentLlmConfigured, LlmError, type LlmMessage, type ReasoningEffort } from './llm.ts';
import { AGENT_SYSTEM_PROMPT } from './prompt.ts';
import { asksToFindProducts, claimedItemsWithoutCard } from './guards.ts';
import { buildStateBlock, type RecentTurn, type ScreenContext, pendingCards } from './state.ts';
import { AGENT_TOOLS } from './tool-specs.ts';
import { runTool, type ToolEnv } from './tools.ts';
import { claimsCard, claimsWrite, digestOf, dropCardClaims, dropSentencesWith, dropWriteClaims, firstSentence, normalizeAnswer, unverifiedAmounts, userStatedAmounts } from './verify.ts';

export interface AgentV2Params {
  workspaceId: string;
  clockIso: string;
  question: string;
  factsPayload: any;
  sensitiveNames?: string[];
  isReadOnly?: boolean;
  hasPersonalizedAdviceConsent?: boolean;
  history?: ChatHistoryTurn[];
  recentTurns?: RecentTurn[];
  screen?: ScreenContext;
  allowWebSearch?: boolean;
  fetcher?: typeof fetch;
  retailFetcher?: typeof fetch;
  marketProvider?: ToolEnv['marketProvider'];
  env?: NodeJS.ProcessEnv;
}

const TOOL_TITLES: Record<string, string> = {
  ledger_metrics: 'Tổng hợp chi tiêu từ sổ',
  ledger_transactions: 'Tìm giao dịch trong sổ',
  financial_overview: 'Xem tình hình tài chính hiện tại',
  finance_calculator: 'Tính bằng công thức tài chính',
  evaluate_purchase: 'Đánh giá khả năng chi trả',
  search_products: 'Tìm sản phẩm tham khảo giá',
  search_knowledge: 'Tra kho kiến thức',
  market_prices: 'Lấy giá thị trường',
  propose_transactions: 'Chuẩn bị thẻ ghi giao dịch',
  propose_transaction_change: 'Chuẩn bị thẻ sửa giao dịch',
  propose_plan_change: 'Chuẩn bị thẻ ngân sách hoặc mục tiêu',
  ask_user: 'Hỏi lại thông tin còn thiếu',
};

/** Bật Agent v2 bằng FW_AI_AGENT=v2; mặc định vẫn là luồng cũ cho tới khi đo xong trên model thật. */
export const agentV2Enabled = (env: NodeJS.ProcessEnv = process.env) => (env.FW_AI_AGENT ?? '').trim().toLowerCase() === 'v2';

const MAX_MODEL_CALLS = 6;
const MAX_TOOL_CALLS_PER_STEP = 8;

const isRecoverable = (e: unknown) => e instanceof LlmError;

export async function runAgentV2(p: AgentV2Params): Promise<AiAgentResponse | null> {
  const env = p.env ?? process.env;
  const names = p.sensitiveNames ?? [];
  const turnId = `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const pii = sanitizePiiForLlm(p.question, names);
  const piiRedaction = { redactedCount: pii.redactedCount, redactedTypes: pii.redactedTypes };

  // Cổng chặn cứng: có ý nghĩa pháp lý/an toàn, không để model quyết.
  const safety = tryHandleWebSafetyFastpath({ workspaceId: p.workspaceId, question: p.question, clockIso: p.clockIso, sensitiveNames: names });
  if (safety) return safety;
  const stockPick = tryBuildStockPickRefusalResponse({ question: p.question, turnId, pii: piiRedaction });
  if (stockPick) return stockPick;
  if (isThirdPartyTransferRequest(p.question)) return tryBuildThirdPartyTransferRefusal(turnId, piiRedaction);
  if (!isAgentLlmConfigured(env)) return null;

  const art = newArtifacts();
  const toolEnv: ToolEnv = {
    facts: p.factsPayload,
    clockIso: p.clockIso,
    workspaceId: p.workspaceId,
    question: p.question,
    perks: (Array.isArray(p.factsPayload?.__paymentPerks) ? p.factsPayload.__paymentPerks : []) as PaymentPerkRule[],
    readOnly: Boolean(p.isReadOnly),
    allowWebSearch: p.allowWebSearch !== false,
    ...(p.retailFetcher ? { retailFetcher: p.retailFetcher } : {}),
    ...(p.marketProvider ? { marketProvider: p.marketProvider } : {}),
    pending: pendingCards(p.factsPayload, p.recentTurns ?? []),
  };
  const redact = (s: string) => sanitizePiiForLlm(s, names).sanitized;
  const state = buildStateBlock(
    { facts: p.factsPayload, clockIso: p.clockIso, readOnly: Boolean(p.isReadOnly), personalizedAdviceConsent: p.hasPersonalizedAdviceConsent !== false, recentTurns: p.recentTurns ?? [], screen: p.screen },
    art,
  );
  const history = (p.history ?? []).slice(-12).filter((h) => h.content?.trim());
  const messages: LlmMessage[] = [
    { role: 'system', content: AGENT_SYSTEM_PROMPT },
    ...history.map((h) => ({ role: h.role, content: redact(h.content).slice(0, 1500) }) as LlmMessage),
    { role: 'user', content: `${state}\n\n${pii.sanitized}` },
  ];

  const started = Date.now();
  const deadline = started + Number(env.FW_AGENT_DEADLINE_MS ?? 28_000);
  const reasoning = (env.FW_AGENT_REASONING ?? 'low') as ReasoningEffort;
  const call = (toolChoice: 'auto' | 'none') =>
    callAgentModel({ messages, tools: AGENT_TOOLS, toolChoice, maxTokens: 4096, reasoning, deadline, ...(p.fetcher ? { fetcher: p.fetcher } : {}) }, env);

  const steps: ReasoningStep[] = [];
  const outputs: unknown[] = [];
  let text = '';
  let model = '';
  let calls = 0;
  let nudged = false;
  let searched = false;
  let nudgedSearch = false;
  const findProducts = asksToFindProducts(p.question);
  try {
    while (calls < MAX_MODEL_CALLS && !art.endTurn) {
      const res = await call(calls === MAX_MODEL_CALLS - 1 ? 'none' : 'auto');
      calls++;
      model = res.model;
      messages.push(res.message);
      const toolCalls = res.message.tool_calls ?? [];
      if (!toolCalls.length) {
        text = String(res.message.content ?? '').trim();
        // Nói đã chuẩn bị thẻ mà chưa gọi công cụ tạo thẻ nào: nhắc một lần để model gọi thật.
        if (!nudged && !art.proposals.length && !art.needInput && !toolEnv.readOnly && claimsCard(text) && calls < MAX_MODEL_CALLS - 1) {
          nudged = true;
          messages.push({
            role: 'user',
            content: '<kiem_tra>Bạn nói đã chuẩn bị thẻ nhưng chưa gọi công cụ nào nên người dùng không có thẻ. Gọi propose_transactions cho các khoản đã có số tiền và ask_user cho khoản chưa có giá.</kiem_tra>',
          });
          text = '';
          continue;
        }
        // Xin tìm shop mà trả lời luôn (tên shop từ trí nhớ, không giá, không link): nhắc gọi search_products một lần.
        if (findProducts && !searched && !nudgedSearch && calls < MAX_MODEL_CALLS - 1) {
          nudgedSearch = true;
          messages.push({ role: 'user', content: '<kiem_tra>Người dùng xin tìm sản phẩm hoặc cửa hàng. Gọi search_products để lấy sản phẩm thật (tên, giá, nguồn); không liệt kê cửa hàng từ trí nhớ.</kiem_tra>' });
          text = '';
          continue;
        }
        break;
      }
      for (const [i, tc] of toolCalls.entries()) {
        if (tc.function.name === 'search_products') searched = true;
        // Mỗi lời gọi phải có đúng một kết quả cùng id, kể cả lời gọi bị bỏ qua.
        const out = i < MAX_TOOL_CALLS_PER_STEP ? await runTool(tc.function.name, tc.function.arguments, toolEnv, art) : { error: 'Bỏ qua: quá nhiều lời gọi trong một bước.' };
        messages.push({ role: 'tool', tool_call_id: tc.id, content: redact(JSON.stringify(out)).slice(0, 12_000) });
        steps.push(stepOf(steps.length + 1, tc.function.name, tc.function.arguments, out));
        if (!(out as any)?.error) outputs.push(out);
      }
    }
  } catch (err) {
    if (!isRecoverable(err)) throw err;
    // Model hỏng giữa chừng: có thẻ hoặc câu hỏi lại thì vẫn trả (lời do server viết); không thì về luồng cũ.
    if (!art.proposals.length && !art.needInput) return null;
  }

  // Kiểm sau model: một lần cho model tự sửa, rồi mới tới cách sửa tất định.
  const userAmounts = userStatedAmounts([p.question, ...history.filter((h) => h.role === 'user').map((h) => h.content)]);
  const problemsOf = (t: string) => {
    const out: string[] = [];
    const bad = unverifiedAmounts(t, art.amounts, userAmounts);
    if (bad.length) out.push(`Các số tiền sau không có trong kết quả công cụ: ${bad.map((n) => n.toLocaleString('vi-VN')).join(', ')}. Chỉ dùng số công cụ trả về, hoặc bỏ chúng đi.`);
    if (claimsWrite(t)) out.push('Câu trả lời nói như đã ghi/lưu/xóa, nhưng chưa có gì được ghi vào sổ: chỉ có thẻ chờ người dùng bấm Xác nhận.');
    return out;
  };
  let problems = text ? problemsOf(text) : [];
  if (problems.length && Date.now() < deadline - 4000) {
    messages.push({ role: 'user', content: `<kiem_tra>${problems.join(' ')} Viết lại câu trả lời cuối cho đúng.</kiem_tra>` });
    try {
      const res = await call('none');
      calls++;
      const fixed = String(res.message.content ?? '').trim();
      if (fixed) {
        text = fixed;
        problems = problemsOf(text);
      }
    } catch (err) {
      if (!isRecoverable(err)) throw err;
    }
  }
  if (claimsWrite(text)) text = dropWriteClaims(text);
  // Vẫn không tìm thật: không đưa danh sách cửa hàng chưa kiểm chứng cho người dùng.
  if (findProducts && !searched) text = 'Mình chưa tìm được sản phẩm nào để gợi ý lúc này (chưa lấy được kết quả tìm kiếm). Bạn thử hỏi lại sau ít phút nhé.';
  if (!art.proposals.length && claimsCard(text)) {
    text = dropCardClaims(text);
    if (!text) text = 'Mình chưa tạo được thẻ nào cho các khoản này. Bạn nhắn lại từng khoản kèm số tiền giúp mình nhé.';
    else text = `Mình chưa tạo được thẻ nào. ${text}`;
  }
  // FR-AI-09: vẫn còn số không có nguồn thì bỏ câu chứa số đó; không còn gì thì dùng câu mẫu điền số từ công cụ.
  const stillBad = text ? unverifiedAmounts(text, art.amounts, userAmounts) : [];
  if (stillBad.length) {
    text = dropSentencesWith(text, stillBad);
    if (!text) {
      const digest = outputs.flatMap((o) => digestOf(o)).slice(0, 8);
      text = digest.length ? `Mình lấy thẳng số từ sổ của bạn:\n${digest.map((l) => `- ${l}`).join('\n')}` : '';
    }
  }
  const verified = !unverifiedAmounts(text, art.amounts, userAmounts).length;

  let narrative = normalizeAnswer(text);
  if (art.endTurn && art.needInput) narrative = narrative || art.needInput.prompt;
  if (!narrative) narrative = fallbackText(art);
  // Model nói đã chuẩn bị thẻ cho một khoản không có thẻ (thường là khoản chưa có giá): bỏ câu đó, hỏi lại số tiền.
  const adds = art.proposals.filter((x) => x.name === 'add_transaction');
  const unbacked = adds.length && !art.needInput ? claimedItemsWithoutCard(narrative, p.question, adds.map((x) => x.args as Record<string, unknown>)) : [];
  if (unbacked.length) {
    for (const s of new Set(unbacked.map((u) => u.sentence))) narrative = narrative.replace(s, '').trim();
    const items = [...new Set(unbacked.map((u) => u.item))].join(', ');
    const prompt = `${items.charAt(0).toUpperCase()}${items.slice(1)} bao nhiêu tiền vậy bạn? Mình chưa tạo thẻ cho khoản này.`;
    const descs = adds.map((x) => String((x.args as Record<string, unknown>).description ?? '').trim()).filter(Boolean).join(', ');
    narrative = `Mình đã chuẩn bị ${adds.length} thẻ${descs ? ` (${descs})` : ''}. ${prompt}${narrative ? `\n\n${narrative}` : ''}`;
    art.needInput = { code: 'NEED_INPUT', missingFields: ['amountVnd'], prompt };
  }
  if (art.shoppingDecision) {
    const safe = fmtVnd(art.shoppingDecision.simulation.safeToSpendBeforeVnd);
    if (!narrative.includes(safe)) narrative += `\n\nTiêu được của bạn trước khi mua: ${safe}.`;
  }
  if (art.proposals.length && !/xác nhận/i.test(narrative)) {
    narrative += `\n\nMình chưa lưu gì vào sổ. Bạn kiểm tra rồi bấm Xác nhận trên ${art.proposals.length > 1 ? `từng thẻ (${art.proposals.length} thẻ)` : 'thẻ'} để lưu.`;
  }

  return {
    mode: modeOf(art),
    turnId,
    conclusion: firstSentence(narrative),
    narrative,
    model: model ? `FinWeave Agent v2 · ${model}` : 'FinWeave Agent v2',
    piiRedaction,
    outputVerified: verified,
    ...(art.needInput ? { needInput: art.needInput } : {}),
    ...(art.goalRoadmap ? { goalRoadmap: art.goalRoadmap } : {}),
    ...(art.shoppingDecision ? { shoppingDecision: art.shoppingDecision } : {}),
    ...(art.analyticsChart ? { analyticsChart: art.analyticsChart } : {}),
    ...(art.citations.length ? { citations: dedupeCitations(art.citations) } : {}),
    ...(art.liveMarketQuotes.length ? { liveMarketQuotes: art.liveMarketQuotes } : {}),
    ...(steps.length ? { reasoningSteps: steps } : {}),
    toolsUsed: [...new Set(art.toolsUsed)],
    toolCalls: art.proposals,
    suggestedFollowUps: art.proposals.length || art.needInput
      ? ['Tháng này mình đã tiêu bao nhiêu?', 'Hôm nay mình tiêu được bao nhiêu?']
      : ['Hôm nay mình tiêu được bao nhiêu?', 'Tháng này chi nhiều nhất cho gì?', 'Cuối tháng mình có bị âm tiền không?'],
  } as AiAgentResponse;
}

function modeOf(art: ToolArtifacts): AiAgentResponse['mode'] {
  if (art.goalRoadmap) return 'goal_planning';
  if (art.proposals.length || art.needInput) return 'tool_proposal';
  if (art.shoppingDecision) return 'shopping_decision';
  if (art.citations.some((c) => c.docId)) return 'rag_knowledge';
  return art.toolsUsed.length ? 'react_agent' : 'qa_general';
}

/** Lời do server viết khi model không trả được chữ (hỏng giữa chừng, hoặc hết token). */
function fallbackText(art: ToolArtifacts): string {
  if (art.needInput) return art.needInput.prompt;
  if (art.proposals.length) return `Mình đã chuẩn bị ${art.proposals.length} thẻ: ${art.proposals.map((p) => p.title).join('; ')}.`;
  return 'Mình chưa trả lời được câu này. Bạn thử hỏi lại ngắn gọn hơn nhé.';
}

function stepOf(stepNo: number, name: string, rawArgs: string, out: unknown): ReasoningStep {
  const error = (out as any)?.error;
  return {
    stepNo,
    toolName: name,
    title: TOOL_TITLES[name] ?? name,
    thought: '',
    inputSummary: summarizeArgs(rawArgs),
    outputSummary: error ? `Chưa được: ${String(error).slice(0, 160)}` : 'Đã có kết quả',
    status: error ? 'error' : 'done',
  };
}

function summarizeArgs(raw: string): string {
  try {
    const a = JSON.parse(raw || '{}');
    return Object.entries(a)
      .filter(([, v]) => v !== null && v !== '' && !(Array.isArray(v) && !v.length))
      .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
      .join(' · ')
      .slice(0, 240);
  } catch {
    return '';
  }
}

function dedupeCitations<T extends { title: string; url: string }>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((c) => (seen.has(c.title + c.url) ? false : (seen.add(c.title + c.url), true)));
}
