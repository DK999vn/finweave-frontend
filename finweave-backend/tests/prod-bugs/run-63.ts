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
function networkSummary(log: Array<{ kind: string; status: number; host: string; detail?: string }>) {
  const counts: Record<string, number> = {};
  const errors: string[] = [];
  for (const e of log) {
    counts[`${e.kind} ${e.host} ${e.status}`] = (counts[`${e.kind} ${e.host} ${e.status}`] ?? 0) + 1;
    if (e.detail && errors.length < 5 && !errors.includes(e.detail)) errors.push(e.detail);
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
  const results: Array<{ n: number; q: string; prod: string; bugs: string[]; status: number; ms: number; mode?: string; model?: string; problems: string[]; conclusion: string }> = [];

  before(async () => {
    net = installNetworkMock(mode, routerTable);
    app = await startProdLikeApp(`pb-${tag.toLowerCase()}`);
    conv = app.conversation();
    eventsAtStart = await app.ledger.count();
  }, { timeout: 300_000 });

  after(async () => {
    const out = process.env.FW_PROD_BUGS_OUT;
    if (out && net) {
      const file = `${out}/${tag}-${mode}.json`;
      mkdirSync(dirname(file), { recursive: true });
      const misses = net?.log.filter((l) => l.kind === 'gemini-router' && l.status !== 200).map((l) => l.q);
      writeFileSync(file, JSON.stringify({ mode, results, routerMisses: mode === 'router-correct' ? misses : undefined, network: networkSummary(net.log) }, null, 2));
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
      const res = await conv.say(u.q);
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
        mode: res.body.mode, model: res.body.model, problems, conclusion: String(res.body.conclusion ?? '').slice(0, 300),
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
