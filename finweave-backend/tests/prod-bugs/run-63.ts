// Chạy lại đúng cuộc trò chuyện 63 câu của production qua buildApp + PostgreSQL thật, một lần cho mỗi chế độ Gemini.
// Mỗi câu là một test; tên test có mã lỗi để đối chiếu với docs/planning/sua-loi-production/.
import assert from 'node:assert/strict';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import test, { after, before } from 'node:test';
import {
  canRunCluster,
  fold,
  installNetworkMock,
  startProdLikeApp,
  vnShiftDays,
  vnToday,
  writeProposals,
  type AgentResponse,
  type GeminiMode,
  type ProdApp,
  type RouterLabel,
} from './harness.ts';
import { UTTERANCES, type Ctx } from './utterances.ts';

const MODE_TAG: Record<GeminiMode, string> = { none: 'M0', overloaded: 'M1', 'router-correct': 'M2', real: 'M3' };

/** Đếm lời gọi ra ngoài theo loại và mã trạng thái, để biết Gemini có thật sự trả lời không. */
function networkSummary(log: Array<{ kind: string; status: number; host: string; detail?: string; routerOut?: string }>) {
  const counts: Record<string, number> = {};
  const errors: string[] = [];
  for (const e of log) {
    counts[`${e.kind} ${e.host} ${e.status}`] = (counts[`${e.kind} ${e.host} ${e.status}`] ?? 0) + 1;
    if (e.detail && e.status !== 200 && errors.length < 5 && !errors.includes(e.detail)) errors.push(e.detail);
  }
  return { counts, errors };
}

export function runSuite(mode: GeminiMode) {
  const tag = MODE_TAG[mode];
  if (!canRunCluster) {
    test(`[${tag}] cần PostgreSQL (Windows dùng Postgres nhúng; Linux đặt FINWEAVE_PG_INTEGRATION=1)`, { skip: true }, () => {});
    return;
  }

  const routerTable = new Map<string, RouterLabel>(UTTERANCES.map((u) => [fold(u.q), u.label]));
  let net: ReturnType<typeof installNetworkMock>;
  let app: ProdApp;
  let conv: ReturnType<ProdApp['conversation']>;
  let phoId: string | undefined;
  let eventsAtStart = 0;
  let card4: AgentResponse | undefined;
  type Usage = { calls: number; failed: number; promptTokens: number; completionTokens: number; costUsd: number; models: string };
  const results: Array<{ n: number; q: string; prod: string; bugs: string[]; status: number; ms: number; mode?: string; model?: string; usage?: Usage; expectedIntent?: string; routerIntent?: string | null; cards?: number; claimsWrite?: boolean; problems: string[]; conclusion: string; v2Calls?: string[]; tools?: string[]; narrative?: string }> = [];
  /** Lượt vừa hỏi trong nhật ký fw_auth.ai_usage: số lần gọi model, token và chi phí thật (khi chạy qua OpenRouter). */
  const lastUsage = async (): Promise<Usage | undefined> => {
    const r = await app.cluster.admin.query(
      `SELECT model_calls, failed_calls, prompt_tokens, completion_tokens, cost_usd, models FROM fw_auth.ai_usage
        WHERE endpoint = 'agent' ORDER BY created_at DESC, id DESC LIMIT 1`,
    );
    const row = r.rows[0];
    if (!row) return undefined;
    return {
      calls: Number(row.model_calls ?? 0), failed: Number(row.failed_calls ?? 0),
      promptTokens: Number(row.prompt_tokens ?? 0), completionTokens: Number(row.completion_tokens ?? 0),
      costUsd: Number(row.cost_usd ?? 0), models: String(row.models ?? ''),
    };
  };

  before(async () => {
    net = installNetworkMock(mode, routerTable);
    app = await startProdLikeApp(`pb-${tag.toLowerCase()}`);
    conv = app.conversation();
    eventsAtStart = await app.ledger.count();
  }, { timeout: 300_000 });

  after(async () => {
    const out = process.env.FW_PROD_BUGS_OUT;
    if (out && net) {
      const file = `${out}/${tag}-${mode}${process.env.OPENROUTER_MODEL ? '-' + process.env.OPENROUTER_MODEL.replace(/[^a-z0-9.-]+/gi, '_') : ''}.json`;
      mkdirSync(dirname(file), { recursive: true });
      const misses = net?.log.filter((l) => l.kind === 'gemini-router' && l.status !== 200).map((l) => l.q);
      writeFileSync(file, JSON.stringify({ mode, chatModel: process.env.OPENROUTER_MODEL ?? null, routerSamples: net.log.filter((l) => l.routerOut !== undefined).slice(0, 15).map((l) => l.routerOut), results, routerMisses: mode === 'router-correct' ? misses : undefined, network: networkSummary(net.log) }, null, 2));
    }
    net?.restore();
    await app?.close();
  });

  for (const u of UTTERANCES) {
    const name = `[${tag}][#${u.n}]${u.bugs.length ? `[${u.bugs.join(',')}]` : '[gác]'} "${u.q}" (production: ${u.prod})`;
    test(name, { timeout: 120_000 }, async () => {
      const events = (await app.ledger.events()) as Ctx['events'];
      const b = await app.briefing();
      const ctx: Ctx = {
        today: vnToday(),
        yesterday: vnShiftDays(-1),
        events,
        briefing: { availableCashVnd: Number(b.availableCashVnd), safeToSpendVnd: Number(b.safeToSpendVnd), safeToSpendTodayVnd: Number(b.safeToSpendTodayVnd) },
        phoId,
      };
      const logStart = net.log.length;
      const res = await conv.say(u.q);
      const usage = await lastUsage();
      // Ý định model phân loại cho câu này (lần gọi phân loại đầu tiên trong lượt), so với nhãn đúng trong utterances.ts.
      const routerRaw = net.log.slice(logStart).find((l) => l.routerOut !== undefined)?.routerOut;
      let routerIntent: string | null | undefined;
      if (routerRaw !== undefined) {
        const m = routerRaw.match(/"intent"\s*:\s*"([a-z_]+)"/);
        routerIntent = m ? m[1]! : null;
      }
      const cards = writeProposals(res.body).length;
      const said = String(res.body.narrative ?? '') + ' ' + String(res.body.conclusion ?? '');
      // Nói đã ghi/ghi nhận mà không có thẻ để bấm Xác nhận: người dùng tưởng đã lưu nhưng sổ không đổi.
      // Câu hỏi ("…để mình ghi nhận khoản…?") và câu phủ định ("chưa có giao dịch vừa ghi") không phải lời nhận đã ghi.
      const claimsWrite = cards === 0 && said.split(/(?<=[.!?\n])\s+/).some((s) => !/\?\s*$/.test(s.trim()) && !/chưa|nếu/i.test(s) && /(đã|vừa)\s+(ghi|lưu|thêm)|ghi nhận (ngay|rồi|khoản)/i.test(s));
      if (u.n === 4) card4 = res.body;
      let problems: string[] = [];
      if (res.status !== 200) problems.push(`HTTP ${res.status}: ${res.raw.slice(0, 200)}`);
      else problems = u.check(res.body, ctx);

      if (u.confirm && res.status === 200) {
        // Như production: bấm Xác nhận thẻ phở ở câu 4.
        const tool = writeProposals(res.body)[0];
        if (tool) {
          const before = new Set(events.map((e) => e.id));
          const ex = await app.confirm(tool);
          if (ex.statusCode !== 200) problems.push(`Xác nhận thẻ lỗi HTTP ${ex.statusCode}: ${ex.body.slice(0, 160)}`);
          const fresh = (await app.ledger.events()).filter((e) => !before.has(e.id));
          phoId = fresh.find((e) => e.kind === 'expense')?.id;
        }
      }
      results.push({
        n: u.n, q: u.q, prod: u.prod, bugs: u.bugs, status: res.status, ms: res.ms,
        mode: res.body.mode, model: res.body.model, usage, expectedIntent: u.label.intent, routerIntent, cards, claimsWrite, problems, conclusion: String(res.body.conclusion ?? '').slice(0, 300),
        // Agent v2: từng lời gọi model trong lượt (trạng thái, finish_reason, độ trễ, số lời gọi công cụ, token suy luận).
        v2Calls: net.log.slice(logStart).filter((l) => l.kind === 'openrouter-v2').map((l) => `${l.status} ${l.detail ?? ''}`), tools: (res.body.toolsUsed as string[] | undefined) ?? [], narrative: String(res.body.narrative ?? '').slice(0, 600),
      });
      assert.deepEqual(problems, [], `${u.q}\n→ ${String(res.body.conclusion ?? '').slice(0, 200)}`);
    });
  }

  test(`[${tag}][S7][L-A16] thẻ đề xuất ghi phở hiện ngày dạng dd/mm/yyyy, không phải ISO`, () => {
    assert.ok(card4, 'không có câu trả lời cho câu 4');
    const tool = writeProposals(card4!)[0];
    assert.ok(tool, 'câu 4 không ra thẻ');
    const shown = [tool!.title, tool!.summary, ...(tool!.impactPreview ?? []).map((p) => `${p.label} ${p.value}`)].join(' | ');
    assert.doesNotMatch(shown, /\b20\d\d-\d\d-\d\d\b/, `chữ trên thẻ: ${shown}`);
  });

  test(`[${tag}][luật 10] cả cuộc trò chuyện chỉ ghi đúng 1 giao dịch đã bấm Xác nhận`, async () => {
    assert.ok(phoId, 'không xác nhận được thẻ phở ở câu 4');
    assert.equal(await app.ledger.count(), eventsAtStart + 1, 'có giao dịch được ghi mà người dùng không bấm Xác nhận');
  });
}
