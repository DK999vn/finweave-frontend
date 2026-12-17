import assert from 'node:assert/strict';
import test from 'node:test';
import { Pool } from 'pg';
import { startCluster } from '../scripts/runtime-cluster.ts';
import { buildApp } from '../src/runtime/app.ts';
import { revision } from '../src/runtime/contracts.ts';
import {
  extractSelfCorrectedText,
  parseNaturalRecordUtterance,
  parseVietnameseMoneyVnd,
  parseVietnameseRelativeDate,
  splitNaturalRecordClauses,
} from '../src/runtime/ai-natural-record.ts';

const canRunCluster = process.platform === 'win32' || process.env.FINWEAVE_PG_INTEGRATION === '1';

const SINGLE_ACCOUNT_FACTS = {
  workspaceId: 'WS-NAT-1',
  accounts: [
    { id: 'acc-momo', payload: { name: 'Ví MoMo', kind: 'wallet', opening: { value: '5000000' }, archived: false } },
  ],
  events: [],
};

const MULTI_ACCOUNT_FACTS = {
  workspaceId: 'WS-NAT-2',
  accounts: [
    { id: 'acc-tpbank', payload: { name: 'TPBank Chính', kind: 'bank', opening: { value: '12000000' }, archived: false } },
    { id: 'acc-momo', payload: { name: 'Ví MoMo', kind: 'wallet', opening: { value: '2500000' }, archived: false } },
  ],
  events: [],
};

function build200UtteranceDataset(): Array<{ text: string; expectedVnd: bigint; expectedCategory: string }> {
  const slang50: Array<{ text: string; expectedVnd: bigint; expectedCategory: string }> = [
    { text: 'trưa ăn phở hai củ rưỡi… à không, bốn lăm nghìn', expectedVnd: 45_000n, expectedCategory: 'Ăn uống' },
    { text: 'sáng uống cà phê 35k', expectedVnd: 35_000n, expectedCategory: 'Ăn uống' },
    { text: 'đổ xăng 80k', expectedVnd: 80_000n, expectedCategory: 'Đi lại' },
    { text: 'mua áo mới 2tr5', expectedVnd: 2_500_000n, expectedCategory: 'Mua sắm' },
    { text: 'đi nhậu hết 2 củ rưỡi', expectedVnd: 2_500_000n, expectedCategory: 'Ăn uống' },
    { text: 'trả tiền grab trăm mốt', expectedVnd: 110_000n, expectedCategory: 'Đi lại' },
    { text: 'ăn bún bò trăm rưỡi', expectedVnd: 150_000n, expectedCategory: 'Ăn uống' },
    { text: 'mua thuốc cảm 5 lít', expectedVnd: 500_000n, expectedCategory: 'Sức khỏe' },
    { text: 'đóng tiền mạng 5 xị', expectedVnd: 500_000n, expectedCategory: 'Hóa đơn' },
    { text: 'trà sữa 45 cành', expectedVnd: 45_000n, expectedCategory: 'Ăn uống' },
    { text: 'ăn tối bốn lăm nghìn', expectedVnd: 45_000n, expectedCategory: 'Ăn uống' },
    { text: 'mua sách nửa triệu', expectedVnd: 500_000n, expectedCategory: 'Mua sắm' },
    { text: 'gửi xe bảy chục', expectedVnd: 70_000n, expectedCategory: 'Đi lại' },
    { text: 'ăn cơm trưa ba mươi nghìn', expectedVnd: 30_000n, expectedCategory: 'Ăn uống' },
    { text: 'uống trà đào sáu mươi lăm nghìn', expectedVnd: 65_000n, expectedCategory: 'Ăn uống' },
    { text: 'tiền điện tháng này 1.250.000đ', expectedVnd: 1_250_000n, expectedCategory: 'Hóa đơn' },
    { text: 'nhận lương 25 củ', expectedVnd: 25_000_000n, expectedCategory: 'Thu nhập' },
    { text: 'nhận thưởng quý 3tr2', expectedVnd: 3_200_000n, expectedCategory: 'Thu nhập' },
    { text: 'mua giày 800k, ý lộn 650k', expectedVnd: 650_000n, expectedCategory: 'Mua sắm' },
    { text: 'trả tiền thuê nhà 4tr8', expectedVnd: 4_800_000n, expectedCategory: 'Hóa đơn' },
    { text: 'khám răng 1 củ 2', expectedVnd: 1_200_000n, expectedCategory: 'Sức khỏe' },
    { text: 'đi taxi về quê 3 lít', expectedVnd: 300_000n, expectedCategory: 'Đi lại' },
    { text: 'uống cafe muối 55 cành', expectedVnd: 55_000n, expectedCategory: 'Ăn uống' },
    { text: 'mua tai nghe một củ rưỡi', expectedVnd: 1_500_000n, expectedCategory: 'Mua sắm' },
    { text: 'mua mì gói 4 xị rưỡi', expectedVnd: 450_000n, expectedCategory: 'Ăn uống' },
    { text: 'trả tiền nước hai trăm hai', expectedVnd: 220_000n, expectedCategory: 'Hóa đơn' },
    { text: 'mua vitamin hết ba xị', expectedVnd: 300_000n, expectedCategory: 'Sức khỏe' },
    { text: 'ăn lẩu 7 lít, nhầm 6 lít thôi', expectedVnd: 600_000n, expectedCategory: 'Ăn uống' },
    { text: 'đặt shopee 299k', expectedVnd: 299_000n, expectedCategory: 'Mua sắm' },
    { text: 'bắt xe ôm 35 nghìn', expectedVnd: 35_000n, expectedCategory: 'Đi lại' },
    { text: 'ăn phở bò năm lăm cành', expectedVnd: 55_000n, expectedCategory: 'Ăn uống' },
    { text: 'đổ xăng đầy bình chín mươi nghìn', expectedVnd: 90_000n, expectedCategory: 'Đi lại' },
    { text: 'thuê trọ 3tr5', expectedVnd: 3_500_000n, expectedCategory: 'Hóa đơn' },
    { text: 'nhận lương freelance nửa củ', expectedVnd: 500_000n, expectedCategory: 'Thu nhập' },
    { text: 'mua đồ tiki 420k', expectedVnd: 420_000n, expectedCategory: 'Mua sắm' },
    { text: 'uống highlands 69 cành', expectedVnd: 69_000n, expectedCategory: 'Ăn uống' },
    { text: 'tiền wifi 220k', expectedVnd: 220_000n, expectedCategory: 'Hóa đơn' },
    { text: 'mua thuốc bổ mắt bốn xị', expectedVnd: 400_000n, expectedCategory: 'Sức khỏe' },
    { text: 'đi grab car 145k', expectedVnd: 145_000n, expectedCategory: 'Đi lại' },
    { text: 'ăn sáng bánh mì 25 nghìn', expectedVnd: 25_000n, expectedCategory: 'Ăn uống' },
    { text: 'chi mua bàn phím 1tr8', expectedVnd: 1_800_000n, expectedCategory: 'Mua sắm' },
    { text: 'hôm qua ăn hủ tiếu 40 cành', expectedVnd: 40_000n, expectedCategory: 'Ăn uống' },
    { text: 'sáng nay uống sinh tố 38k', expectedVnd: 38_000n, expectedCategory: 'Ăn uống' },
    { text: 'đặt be đi làm 52 nghìn', expectedVnd: 52_000n, expectedCategory: 'Đi lại' },
    { text: 'thanh toán tiền điện 950k', expectedVnd: 950_000n, expectedCategory: 'Hóa đơn' },
    { text: 'khám bệnh tổng quát 2 củ', expectedVnd: 2_000_000n, expectedCategory: 'Sức khỏe' },
    { text: 'thưởng dự án 5tr', expectedVnd: 5_000_000n, expectedCategory: 'Thu nhập' },
    { text: 'mua quần jean 350 cành', expectedVnd: 350_000n, expectedCategory: 'Mua sắm' },
    { text: 'trưa ăn cơm tấm 50k, khoan 60k mới đúng', expectedVnd: 60_000n, expectedCategory: 'Ăn uống' },
    { text: 'gửi xe tháng 120k', expectedVnd: 120_000n, expectedCategory: 'Đi lại' },
  ];

  const templates: Array<{ phrase: string; category: string }> = [
    { phrase: 'ăn cơm trưa', category: 'Ăn uống' },
    { phrase: 'uống cà phê sữa', category: 'Ăn uống' },
    { phrase: 'ăn phở bò', category: 'Ăn uống' },
    { phrase: 'đặt trà sữa', category: 'Ăn uống' },
    { phrase: 'ăn bún chả', category: 'Ăn uống' },
    { phrase: 'đi grab ra ga', category: 'Đi lại' },
    { phrase: 'đổ xăng xe máy', category: 'Đi lại' },
    { phrase: 'gửi xe bệnh viện', category: 'Đi lại' },
    { phrase: 'bắt taxi về nhà', category: 'Đi lại' },
    { phrase: 'đóng tiền điện', category: 'Hóa đơn' },
    { phrase: 'thanh toán internet', category: 'Hóa đơn' },
    { phrase: 'trả tiền nước sinh hoạt', category: 'Hóa đơn' },
    { phrase: 'mua áo thun trên shopee', category: 'Mua sắm' },
    { phrase: 'mua giày chạy bộ', category: 'Mua sắm' },
    { phrase: 'mua sách lazada', category: 'Mua sắm' },
    { phrase: 'mua thuốc ho ở nhà thuốc', category: 'Sức khỏe' },
    { phrase: 'đi khám nha khoa', category: 'Sức khỏe' },
    { phrase: 'nhận lương tháng', category: 'Thu nhập' },
    { phrase: 'nhận thưởng cuối tháng', category: 'Thu nhập' },
    { phrase: 'ăn tối cùng bạn', category: 'Ăn uống' },
  ];
  const amounts: Array<{ token: string; vnd: bigint }> = [
    { token: '35k', vnd: 35_000n },
    { token: '45 cành', vnd: 45_000n },
    { token: '120k', vnd: 120_000n },
    { token: '250 nghìn', vnd: 250_000n },
    { token: '500.000đ', vnd: 500_000n },
    { token: '1tr2', vnd: 1_200_000n },
    { token: '2 lít', vnd: 200_000n },
    { token: '3 xị', vnd: 300_000n },
  ];

  const generated: Array<{ text: string; expectedVnd: bigint; expectedCategory: string }> = [];
  for (let i = 0; i < 150; i++) {
    const t = templates[i % templates.length]!;
    const a = amounts[Math.floor(i / templates.length) % amounts.length]!;
    const dayPrefix = i % 3 === 0 ? 'hôm qua ' : i % 3 === 1 ? 'sáng nay ' : '';
    generated.push({
      text: `${dayPrefix}${t.phrase} ${a.token}`,
      expectedVnd: a.vnd,
      expectedCategory: t.category,
    });
  }
  return [...slang50, ...generated];
}

test('FR-REC-01 unit: 200-utterance dataset (including 50 slang & self-correction cases) hits >=98% amount and >=90% category', () => {
  const dataset = build200UtteranceDataset();
  assert.equal(dataset.length, 200);

  let amountExact = 0;
  let categoryMatch = 0;
  const misses: string[] = [];

  for (const row of dataset) {
    const res = parseNaturalRecordUtterance({
      text: row.text,
      clockIso: '2026-11-30T10:00:00+07:00',
      factsPayload: SINGLE_ACCOUNT_FACTS,
      workspaceVersion: 3,
    });
    assert.ok(res && res.kind === 'proposals', `Expected proposal for: ${row.text}`);
    const p = res.proposals[0]!;
    const gotVnd = BigInt(Number(p.args.amountVnd));
    if (gotVnd === row.expectedVnd) amountExact++;
    else misses.push(`AMT "${row.text}": got=${gotVnd}, want=${row.expectedVnd}`);
    if (p.args.category === row.expectedCategory) categoryMatch++;
    else misses.push(`CAT "${row.text}": got=${p.args.category}, want=${row.expectedCategory}`);
  }

  const amountRate = amountExact / dataset.length;
  const catRate = categoryMatch / dataset.length;
  assert.ok(amountRate >= 0.98, `Amount rate ${(amountRate * 100).toFixed(1)}% < 98%; misses=${misses.slice(0, 5).join('; ')}`);
  assert.ok(catRate >= 0.9, `Category rate ${(catRate * 100).toFixed(1)}% < 90%; misses=${misses.slice(0, 5).join('; ')}`);

  // Self-correction exact specimen from FR-REC-01
  assert.equal(parseVietnameseMoneyVnd('trưa ăn phở hai củ rưỡi… à không, bốn lăm nghìn'), 45_000n);
  assert.equal(extractSelfCorrectedText('trưa ăn phở hai củ rưỡi… à không, bốn lăm nghìn').selfCorrected, true);
});

test('FR-REC-01 unit: multi-clause recording, Vietnamese relative dates (+07:00), and Q&A non-interference', () => {
  const multi = parseNaturalRecordUtterance({
    text: 'sáng cà phê 30k, trưa ăn cơm 45k',
    clockIso: '2026-11-30T10:00:00+07:00',
    factsPayload: SINGLE_ACCOUNT_FACTS,
    workspaceVersion: 1,
  });
  assert.ok(multi && multi.kind === 'proposals');
  assert.equal(multi.proposals.length, 2);
  assert.equal(multi.proposals[0]!.args.amountVnd, 30_000);
  assert.equal(multi.proposals[1]!.args.amountVnd, 45_000);
  assert.equal(multi.totalVnd, 75_000n);

  assert.equal(splitNaturalRecordClauses('sáng cà phê 30k, trưa ăn cơm 45k').length, 2);
  assert.equal(parseVietnameseRelativeDate('hôm qua đổ xăng 80k', '2026-11-30T10:00:00+07:00'), '2026-11-29');
  assert.equal(parseVietnameseRelativeDate('hôm kia ăn phở 50k', '2026-11-30T10:00:00+07:00'), '2026-11-28');
  assert.equal(parseVietnameseRelativeDate('thứ 6 tuần trước đi grab 90k', '2026-11-30T10:00:00+07:00'), '2026-11-27');

  // Questions must NOT trigger natural-record proposals
  for (const question of [
    'Tháng này ăn uống hết bao nhiêu?',
    'Hôm nay tôi tiêu được tối đa bao nhiêu?',
    'Cà phê 30k sáng nay có hợp lý không?',
    'Tôi có nên mua iPhone 25 triệu không?',
  ]) {
    assert.equal(
      parseNaturalRecordUtterance({
        text: question,
        clockIso: '2026-11-30T10:00:00+07:00',
        factsPayload: SINGLE_ACCOUNT_FACTS,
        workspaceVersion: 1,
      }),
      null,
      `Question should not become a record proposal: ${question}`,
    );
  }
});

test('FR-REC-02 unit: missing amount, missing category, and multi-account ambiguity ask instead of guessing', () => {
  const noAmount = parseNaturalRecordUtterance({
    text: 'trưa ăn phở',
    clockIso: '2026-11-30T10:00:00+07:00',
    factsPayload: SINGLE_ACCOUNT_FACTS,
    workspaceVersion: 1,
  });
  assert.ok(noAmount && noAmount.kind === 'need_input');
  assert.ok(noAmount.needInput.missingFields.includes('amountVnd'));

  const noCat = parseNaturalRecordUtterance({
    text: 'trả tiền abc xyz 150k',
    clockIso: '2026-11-30T10:00:00+07:00',
    factsPayload: SINGLE_ACCOUNT_FACTS,
    workspaceVersion: 1,
  });
  assert.ok(noCat && noCat.kind === 'need_input');
  assert.ok(noCat.needInput.missingFields.includes('category'));

  const noAcc = parseNaturalRecordUtterance({
    text: 'trưa ăn phở 45k',
    clockIso: '2026-11-30T10:00:00+07:00',
    factsPayload: MULTI_ACCOUNT_FACTS,
    workspaceVersion: 1,
  });
  assert.ok(noAcc && noAcc.kind === 'need_input');
  assert.ok(noAcc.needInput.missingFields.includes('accountId'));
  assert.equal(noAcc.quickChoices.length, 2);
});

test('FR-REC-03 real PostgreSQL: preview does not write DB, Read-Only blocks proposal, stale version returns 409 diff, confirm writes once', { skip: !canRunCluster }, async () => {
  process.env.FW_ENABLE_DEMO_SANDBOX = '1';
  const cluster = await startCluster('m05-t01-rec-' + Date.now());
  const pool = new Pool({ connectionString: cluster.configs.user.databaseUrl, max: 6 });
  pool.on('error', () => {});
  const app = await buildApp(cluster.configs.user, pool, { async send() {} });
  const origin = cluster.configs.user.origin;

  try {
    const sbRes = await app.inject({
      method: 'POST',
      url: '/v2/demo/sandbox',
      headers: { origin, 'content-type': 'application/json', 'x-fw-contract-revision': revision, 'x-fw-client': 'web' },
      // S4 (N1): Dùng thử mặc định chưa đồng ý; người dùng tự tích "Phân tích bằng AI" trước khi hỏi sổ.
      payload: JSON.stringify({ consents: ['transaction_analysis', 'ocr_receipts', 'personalized_advice'] }),
    });
    assert.equal(sbRes.statusCode, 200, sbRes.body);
    const sandbox = sbRes.json();
    const cookies = (sbRes.headers['set-cookie'] as string[]).map((c) => c.split(';')[0]);
    const csrf = (cookies.find((c) => /csrf/i.test(c.split('=')[0])) ?? '').split('=')[1] ?? '';
    const call = (method: 'GET' | 'POST', url: string, payload?: unknown) =>
      app.inject({
        method,
        url,
        headers: {
          origin,
          cookie: cookies.join('; '),
          'x-fw-csrf': csrf,
          'content-type': 'application/json',
          'x-fw-contract-revision': revision,
          'x-fw-client': 'web',
        },
        ...(payload === undefined ? {} : { payload: JSON.stringify(payload) }),
      });

    const countEvents = async () =>
      Number((await cluster.admin.query('SELECT count(*)::int AS n FROM fw_finance.events WHERE workspace_id = $1', [sandbox.workspaceId])).rows[0].n);

    // 1. Read-Only tier blocks proposal creation
    assert.equal((await call('POST', '/v2/privacy/ai-permission', { tier: 'read_only', expiresInDays: 7 })).statusCode, 200);
    const roRes = (await call('POST', '/v2/ai/agent', { question: 'trưa ăn phở hai củ rưỡi… à không, bốn lăm nghìn' })).json();
    assert.equal((roRes.toolCalls ?? []).length, 0);

    // 2. Grant Co-Pilot -> missing amount returns NEED_INPUT with 0 proposals & 0 DB writes
    assert.equal((await call('POST', '/v2/privacy/ai-permission', { tier: 'co_pilot', expiresInDays: 7 })).statusCode, 200);
    const beforeCount = await countEvents();
    const askAmt = (await call('POST', '/v2/ai/agent', { question: 'trưa ăn phở' })).json();
    assert.equal((askAmt.toolCalls ?? []).length, 0);
    assert.ok(askAmt.needInput?.missingFields?.includes('amountVnd'));
    assert.equal(await countEvents(), beforeCount);

    // 3. Create 2 previews for self-corrected 45k & 30k; neither writes DB
    const cashBefore = Number((await call('GET', '/v2/ai/briefing')).json().availableCashVnd);
    const p1Res = (await call('POST', '/v2/ai/agent', { question: 'trưa ăn phở hai củ rưỡi… à không, bốn lăm nghìn' })).json();
    const p2Res = (await call('POST', '/v2/ai/agent', { question: 'chi sáng cà phê 30k' })).json();
    assert.equal(p1Res.toolCalls.length, 1);
    assert.equal(p1Res.toolCalls[0].args.amountVnd, 45_000);
    assert.equal(p1Res.toolCalls[0].args.category, 'Ăn uống');
    assert.equal(await countEvents(), beforeCount, 'preview must not write events');

    // 4. Confirm p1 writes exactly 1 transaction and reduces spendable cash by 45.000 đ
    const exec1 = await call('POST', '/v2/ai/tool-execute', {
      workspaceId: sandbox.workspaceId,
      toolName: 'add_transaction',
      args: p1Res.toolCalls[0].args,
    });
    assert.equal(exec1.statusCode, 200, exec1.body);
    assert.equal(await countEvents(), beforeCount + 1);
    const cashAfter1 = Number((await call('GET', '/v2/ai/briefing')).json().availableCashVnd);
    assert.equal(cashAfter1, cashBefore - 45_000);

    // 5. Confirming p2 with stale expectedWorkspaceVersion -> HTTP 409 STALE_PROPOSAL with diff, 0 DB write
    const staleRes = await call('POST', '/v2/ai/tool-execute', {
      workspaceId: sandbox.workspaceId,
      toolName: 'add_transaction',
      args: p2Res.toolCalls[0].args,
    });
    assert.equal(staleRes.statusCode, 409, staleRes.body);
    const staleBody = staleRes.json();
    assert.equal(staleBody.code, 'STALE_PROPOSAL');
    assert.equal(staleBody.diff?.stale, true);
    assert.equal(await countEvents(), beforeCount + 1, 'stale confirmation must not write events');
  } finally {
    await app.close();
    await pool.end();
    await cluster.stop();
  }
});
