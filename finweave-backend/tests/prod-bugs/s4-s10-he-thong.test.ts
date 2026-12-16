// S4 · Đồng ý và chính sách, S5 · Con số, S9 · Hạ tầng, S10 · Dữ liệu mẫu (docs/planning/sua-loi-production/).
// Chạy qua buildApp + PostgreSQL thật như run-63.ts; một cụm Postgres cho cả file.
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import type { FastifyRequest } from 'fastify';
import { normalizeSandboxConsents } from '../../src/runtime/sandbox.ts';
import { verifyCloudflareAccessHeaders } from '../../src/runtime/admin-access-slo.ts';
import { canRunCluster, fmtVnd, installNetworkMock, startProdLikeApp, type ProdApp } from './harness.ts';

const PROCESSING_PURPOSES = ['transaction_analysis', 'ocr_receipts', 'personalized_advice'];

// ---------- Không cần CSDL ----------

test('[S4][N1] Dùng thử không gửi lựa chọn đồng ý thì máy chủ không được tự coi là đã đồng ý', () => {
  // CON-L02: "Im lặng hoặc ô tích sẵn không được tính là đồng ý".
  const granted = normalizeSandboxConsents(undefined).filter((p) => PROCESSING_PURPOSES.includes(p));
  assert.deepEqual(granted, [], `máy chủ tự bật: ${granted.join(', ')} (sandbox.ts dòng 19–23, 36)`);
});

test('[S4][N1 gác] lựa chọn người dùng gửi lên được giữ nguyên', () => {
  assert.deepEqual(normalizeSandboxConsents(['age_18_plus']), ['age_18_plus']);
  assert.deepEqual(normalizeSandboxConsents(['transaction_analysis', 'x-khong-hop-le']), ['transaction_analysis']);
});

const fakeReq = (headers: Record<string, string>) => ({ headers }) as unknown as FastifyRequest;

test('[S9][N12] cổng Admin không được tin header Cloudflare Access giả', () => {
  // Chỉ kiểm có header, không kiểm chữ ký JWT với khóa công khai của Cloudflare (admin-access-slo.ts dòng 14–35).
  const r = verifyCloudflareAccessHeaders(
    fakeReq({ 'cf-access-authenticated-user-email': 'ke-gian@example.com', 'cf-access-jwt-assertion': 'khong-phai-jwt' }),
    { isProduction: true },
  );
  assert.equal(r.allowed, false, `chấp nhận JWT giả, email = ${r.email}`);
});

test('[S9][N12 gác] thiếu header thì bị chặn', () => {
  assert.equal(verifyCloudflareAccessHeaders(fakeReq({}), { isProduction: true }).allowed, false);
});

// ---------- Cần PostgreSQL ----------

let app: ProdApp;
let net: ReturnType<typeof installNetworkMock>;

if (canRunCluster) {
  before(async () => {
    net = installNetworkMock('none', new Map());
    app = await startProdLikeApp('pb-s4s10');
  }, { timeout: 300_000 });
  after(async () => {
    net?.restore();
    await app?.close();
  });
}

const pg = { skip: !canRunCluster, timeout: 180_000 };

/** Tìm mảng đầu tiên có khóa `key` ở bất kỳ tầng nào của JSON. */
function findArray(obj: unknown, key: string): unknown[] | null {
  if (!obj || typeof obj !== 'object') return null;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (k === key && Array.isArray(v)) return v;
    const inner = findArray(v, key);
    if (inner) return inner;
  }
  return null;
}

test('[S4][N1] Dùng thử gửi body rỗng thì workspace không có đồng ý xử lý nào', pg, async () => {
  const s = await app.openSandbox({ scenario: 'F-MOMO-DEMO' });
  // Máy chủ trả lại danh sách nó đã ghi vào fw_ai.user_data_consents (app.ts, route /v2/demo/sandbox).
  const recorded = (s.info.consents ?? []) as string[];
  const onRecorded = PROCESSING_PURPOSES.filter((p) => recorded.includes(p));
  assert.deepEqual(onRecorded, [], `máy chủ tự ghi đồng ý khi client không gửi gì: ${onRecorded.join(', ')}`);
  const ov = await s.call('GET', `/v2/privacy/overview?workspaceId=${s.info.workspaceId}`);
  assert.equal(ov.statusCode, 200, ov.body);
  const list = findArray(ov.json(), 'consents');
  assert.ok(list, `không thấy mảng "consents" trong /v2/privacy/overview: ${ov.body.slice(0, 200)}`);
  const onOverview = PROCESSING_PURPOSES.filter((p) => JSON.stringify(list).includes(`"${p}"`));
  assert.deepEqual(onOverview, [], `trang quyền riêng tư hiện đã đồng ý: ${onOverview.join(', ')}`);
});

test('[S4][N2] khối "Đồng ý theo mục đích" (/v2/privacy/purposes) phải khớp đồng ý đã lưu', pg, async () => {
  const s = await app.openSandbox({ scenario: 'F-MOMO-DEMO', consents: ['transaction_analysis', 'ocr_receipts', 'personalized_advice', 'age_18_plus'] });
  const r = await s.call('GET', `/v2/privacy/purposes?workspaceId=${s.info.workspaceId}`);
  assert.equal(r.statusCode, 200, r.body);
  const p = r.json() as Record<string, boolean>;
  // Người dùng đã đồng ý OCR và cá nhân hóa tư vấn; khối này lại hiện TẮT (bản đồ trong bộ nhớ, ai-pii-shield.ts dòng 27, 145).
  assert.equal(p.ocr_receipts, true, `ocr_receipts = ${p.ocr_receipts}`);
  assert.equal(p.personalized_advice, true, `personalized_advice = ${p.personalized_advice}`);
});

// Dấu hiệu Trợ lý dùng số liệu sổ của người dùng: thẻ mua sắm nêu "Tiêu được … <số> ₫" (khám phá 15/12: câu ghi chú
// "Đã áp dụng bối cảnh sổ cái…" không xuất hiện khi chạy không Gemini, nên không dùng nó làm dấu hiệu).
const USED_PERSONAL = /Tiêu được[^"]{0,20}\d{1,3}(?:\.\d{3})+ ₫/;
const SHOP_Q = 'Mua tai nghe 2,9 triệu bây giờ có ổn không?';

test('[S4][N2 gác] có đồng ý "Cá nhân hóa tư vấn" thì thẻ mua sắm chấm theo Tiêu được của người dùng (điều kiện để 2 test dưới có nghĩa)', pg, async () => {
  const s = await app.openSandbox({ scenario: 'F-MOMO-DEMO', consents: ['transaction_analysis', 'ocr_receipts', 'personalized_advice', 'age_18_plus'] });
  const r = await s.ask(SHOP_Q);
  assert.equal(r.status, 200, r.raw.slice(0, 200));
  assert.match(r.raw, USED_PERSONAL, `câu trả lời không nêu Tiêu được của người dùng, nên 2 test rút đồng ý bên dưới không đo được gì: ${r.raw.slice(0, 300)}`);
});

test('[S4][N2] tắt "Cá nhân hóa tư vấn" ở khối này phải có hiệu lực ngay cho Trợ lý', pg, async () => {
  const s = await app.openSandbox({ scenario: 'F-MOMO-DEMO', consents: ['transaction_analysis', 'ocr_receipts', 'personalized_advice', 'age_18_plus'] });
  const before = await s.ask(SHOP_Q);
  assert.match(before.raw, USED_PERSONAL, 'điều kiện đầu không thỏa: trước khi tắt đã không có dòng bối cảnh sổ');
  const off = await s.call('PUT', '/v2/privacy/purposes', { workspaceId: s.info.workspaceId, purpose: 'personalized_advice', granted: false });
  assert.equal(off.statusCode, 200, off.body);
  const r = await s.ask(SHOP_Q);
  assert.equal(r.status, 200, r.raw.slice(0, 200));
  assert.doesNotMatch(r.raw, USED_PERSONAL, 'Đã tắt "Cá nhân hóa tư vấn" mà thẻ mua sắm vẫn chấm theo Tiêu được trong sổ của người dùng');
});

test('[S4][N2] rút đồng ý "Cá nhân hóa tư vấn" qua /v2/privacy/consents thì thẻ mua sắm ngừng dùng số liệu sổ', pg, async () => {
  const s = await app.openSandbox({ scenario: 'F-MOMO-DEMO', consents: ['transaction_analysis', 'personalized_advice', 'age_18_plus'] });
  const before = await s.ask(SHOP_Q);
  assert.match(before.raw, USED_PERSONAL, 'điều kiện đầu không thỏa: trước khi rút đã không có dòng bối cảnh sổ');
  const w = await s.call('POST', '/v2/privacy/consents', { workspaceId: s.info.workspaceId, purposes: ['transaction_analysis', 'age_18_plus'] });
  assert.equal(w.statusCode, 200, w.body);
  const r = await s.ask(SHOP_Q);
  assert.equal(r.status, 200, r.raw.slice(0, 200));
  assert.doesNotMatch(r.raw, USED_PERSONAL, 'Đã rút "Cá nhân hóa tư vấn" (lưu trong CSDL) mà thẻ mua sắm vẫn chấm theo Tiêu được của người dùng (shopping_decision không kiểm đồng ý)');
});

test('[S4][FR-PRIV-02] chưa đồng ý phân tích giao dịch thì câu hỏi kiến thức chung vẫn được trả lời', pg, async () => {
  // FR-PRIV-02: không đồng ý thì không đọc sổ, nhưng vẫn trả lời chung. app.ts dòng 456 trả 403 cho MỌI câu.
  const s = await app.openSandbox({ scenario: 'F-MOMO-DEMO', consents: ['age_18_plus'] });
  const r = await s.ask('lãi kép là gì');
  assert.equal(r.status, 200, `HTTP ${r.status}: ${r.raw.slice(0, 160)}`);
});

test('[S4][FR-PRIV-02 gác] chưa đồng ý phân tích giao dịch thì không được đọc số trong sổ', pg, async () => {
  const s = await app.openSandbox({ scenario: 'F-MOMO-DEMO', consents: ['age_18_plus'] });
  const r = await s.ask('tháng này tiêu bao nhiêu rồi');
  const total = '8.559.000';
  assert.ok(r.status === 403 || !r.raw.includes(total), `đọc sổ khi chưa đồng ý: ${r.raw.slice(0, 160)}`);
});

test('[S5][L-A15] "Tiêu được" ở bản tin, thẻ mua sắm và radar dự báo là MỘT con số', pg, async () => {
  const s = await app.openSandbox({ scenario: 'F-MOMO-DEMO', consents: ['transaction_analysis', 'ocr_receipts', 'personalized_advice', 'age_18_plus'] });
  await app.clearRates();
  const b = (await s.call('GET', '/v2/ai/briefing')).json() as { safeToSpendVnd: number };
  const want = Number(b.safeToSpendVnd);
  const seen: string[] = [];
  for (const q of ['Mua tai nghe 2,9 triệu bây giờ có ổn không?', 'dự báo cuối tháng mình còn bao nhiêu']) {
    const r = await s.ask(q);
    const m = `${r.body.conclusion ?? ''} ${r.body.narrative ?? ''}`.match(/Tiêu được(?: \(từ)? ([\d.]+) ₫/);
    if (m && Number(m[1]!.replace(/\./g, '')) !== want) seen.push(`"${q}" → ${m[1]} ₫`);
  }
  assert.deepEqual(seen, [], `bản tin: ${fmtVnd(want)} ₫`);
});

test('[S9][N12] máy chủ người dùng (profile user) không được mở đường /v2/ops/*', pg, async () => {
  const r = await app.app.inject({
    method: 'GET',
    url: '/v2/ops/access-policy',
    headers: { 'cf-access-authenticated-user-email': 'ke-gian@example.com', 'cf-access-jwt-assertion': 'khong-phai-jwt' },
  });
  // app.ts dòng 1562 đăng ký registerAdminAccessAndSloRoutes cho mọi profile.
  assert.equal(r.statusCode, 404, `HTTP ${r.statusCode}: ${r.body.slice(0, 160)}`);
});

test('[S9][N13] lượt trả lời của Trợ lý không giữ kết nối CSDL trong lúc chờ Gemini', pg, async () => {
  // app.ts ~dòng 450: cả lượt AI chạy trong một unitOfWork, giữ 1 kết nối suốt thời gian chờ mô hình.
  const original = globalThis.fetch;
  const held: number[] = [];
  process.env.GEMINI_API_KEY = 'test-only-fake-gemini-key';
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
    if (url.hostname === 'generativelanguage.googleapis.com') {
      await new Promise((r) => setTimeout(r, 300));
      held.push(app.pool.totalCount - app.pool.idleCount);
      return new Response(JSON.stringify({ error: { code: 503, message: 'overloaded' } }), { status: 503 });
    }
    if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') return original(input, init);
    throw new TypeError('fetch failed (network disabled)');
  }) as typeof fetch;
  try {
    await app.ask('mẹ cho 500k');
  } finally {
    globalThis.fetch = original;
    delete process.env.GEMINI_API_KEY;
  }
  assert.ok(held.length > 0, 'không có lời gọi Gemini nào');
  assert.equal(Math.max(...held), 0, `số kết nối CSDL đang bị giữ khi chờ Gemini: ${held.join(', ')}`);
});

test('[S9][N13] nhiều lượt Trợ lý chậm cùng lúc không làm getSession lỗi 503', pg, async () => {
  const original = globalThis.fetch;
  process.env.GEMINI_API_KEY = 'test-only-fake-gemini-key';
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
    if (url.hostname === 'generativelanguage.googleapis.com') {
      await new Promise((r) => setTimeout(r, 3000));
      return new Response(JSON.stringify({ error: { code: 503, message: 'overloaded' } }), { status: 503 });
    }
    if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') return original(input, init);
    throw new TypeError('fetch failed (network disabled)');
  }) as typeof fetch;
  try {
    // 24 người dùng (24 phiên) hỏi cùng lúc, mỗi lượt chờ Gemini; pool production có 20 kết nối (main.ts dòng 29).
    const users = await Promise.all(Array.from({ length: 24 }, () => app.openSandbox({ scenario: 'F-MOMO-DEMO', consents: ['transaction_analysis', 'age_18_plus'] })));
    await app.clearRates();
    const turns = users.map((u) => u.call('POST', '/v2/ai/agent', { workspaceId: u.info.workspaceId, question: 'mẹ cho 500k' }));
    await new Promise((r) => setTimeout(r, 800));
    const sessions = await Promise.all(users.slice(0, 5).map((u) => u.rpc('getSession')));
    const done = await Promise.all(turns);
    const bad = [...sessions.map((r) => `getSession ${r.statusCode}`), ...done.map((r) => `ai/agent ${r.statusCode}`)].filter((x) => /\b5\d\d\b/.test(x));
    assert.deepEqual(bad, [], 'có lỗi 5xx khi nhiều lượt Trợ lý chờ Gemini cùng lúc');
  } finally {
    globalThis.fetch = original;
    delete process.env.GEMINI_API_KEY;
  }
});

test('[S10][L-C9] dữ liệu mẫu: mọi danh mục đã chi trong tháng đều có trong ngân sách mẫu (Kế hoạch không đỏ sẵn)', pg, async () => {
  // Tiền thuê nhà 6.500.000 ₫ ("Nhà ở", sandbox.ts dòng 82) không có trong ngân sách (dòng 311–327),
  // nên Kế hoạch hiện "−6.500.000 ₫" ngay khi mở.
  const ws = app.sandbox.workspaceId;
  const month = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 7);
  const bud = await app.cluster.admin.query(`SELECT payload FROM fw_business.budgets WHERE workspace_id = $1`, [ws]);
  const budgeted = new Set<string>((bud.rows[0]?.payload?.categories ?? []).map((c: any) => String(c.category)));
  const evs = await app.ledger.events();
  const spent = new Map<string, number>();
  for (const e of evs) if (e.kind === 'expense' && e.posting === 'posted' && String(e.date).startsWith(month)) spent.set(e.category, (spent.get(e.category) ?? 0) + e.amount);
  const missing = [...spent].filter(([c]) => !budgeted.has(c)).map(([c, v]) => `${c} ${fmtVnd(v)} ₫`);
  assert.deepEqual(missing, [], `ngân sách mẫu chỉ có: ${[...budgeted].join(', ')}`);
});
