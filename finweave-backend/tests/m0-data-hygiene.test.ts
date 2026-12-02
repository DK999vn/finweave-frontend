import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { Pool } from 'pg';
import {
  classifyNeedTier,
  detectOutlierAndQualityIssues,
  learnMerchantCorrection,
  normalizeMerchantName,
} from '../src/runtime/data-hygiene.ts';
import { parseReceiptLineItems } from '../src/runtime/screenshot-parser.ts';
import { executeScopedLedgerSql, LEDGER_VIEW_DDL, validateSafeLedgerSql } from '../src/runtime/ai-text-to-sql.ts';
import { startCluster } from '../scripts/runtime-cluster.ts';
import { buildApp } from '../src/runtime/app.ts';
import { contract, revision } from '../src/runtime/contracts.ts';
import { token } from '../src/runtime/crypto.ts';
import { unitOfWork } from '../src/runtime/uow.ts';

test('M0 Unit: Merchant normalization, self-learning correction & Need/Want classification', () => {
  const grab1 = normalizeMerchantName('GRAB*A-123');
  assert.equal(grab1.canonical, 'Grab');
  assert.equal(grab1.suggestedCategory, 'Đi lại');
  assert.equal(grab1.needTier, 'needs');
  assert.equal(grab1.changed, true);

  const grabFood = normalizeMerchantName('GRABFOOD - Bún bò Huế');
  assert.equal(grabFood.canonical, 'Grab');
  assert.equal(grabFood.suggestedCategory, 'Ăn uống');
  assert.equal(grabFood.needTier, 'wants');

  assert.equal(normalizeMerchantName('CONG TY TNHH GRAB').canonical, 'Grab');
  assert.equal(normalizeMerchantName('FJM Trà thái').canonical, 'FujiMart');
  assert.equal(normalizeMerchantName('HL COFFEE').canonical, 'Highlands Coffee');
  assert.equal(normalizeMerchantName('Grab đi sân bay').changed, false);

  const learned = learnMerchantCorrection([], {
    rawPattern: 'QUAN CO BA',
    canonicalName: 'Cơm Tấm Cô Ba',
    defaultCategory: 'Ăn uống',
    needTier: 'needs',
    nowIso: '2026-11-25T10:00:00Z',
  });
  const afterLearn = normalizeMerchantName('QUAN CO BA Q3', learned.rules);
  assert.equal(afterLearn.canonical, 'Cơm Tấm Cô Ba');
  assert.equal(afterLearn.suggestedCategory, 'Ăn uống');
  assert.equal(afterLearn.learned, true);

  assert.equal(classifyNeedTier('Hóa đơn', 'Tiền điện EVN'), 'needs');
  assert.equal(classifyNeedTier('Ăn uống', 'Highlands Coffee'), 'wants');
  assert.equal(classifyNeedTier('Khác', 'Sửa chữa xe máy đột xuất'), 'unexpected');
});

test('M0 Unit: FujiMart 6-item OCR parser & multi-category line-item splitting', () => {
  const fujimartText = [
    'SIÊU THỊ FUJIMART',
    'PHIẾU TÍNH TIỀN',
    'Ngày hóa đơn: 21/11/2026 17:45',
    'Số GD: FJM20261121001',
    '100001 Lavie+Ki6rn Nddc khoång chai 5L',
    '100002 Vietcoco Nudc dita tutai höp 330ml',
    '100003 FJM Trå thåi',
    '100004 COOL AIR KCS boc hd khuynh diep',
    '100005 FJM Trå bi dao suang såo hqt chia',
    '100006 quy nhån socola 1059',
    'Tổng cộng: 106.500 VND',
    'VnPay: 106.500 VND',
  ].join('\n');

  const items = parseReceiptLineItems(fujimartText, 106_500);
  assert.equal(items.length, 6);
  assert.equal(items[0].itemName, 'Lavie+Kiềm Nước khoáng chai 5L');
  assert.equal(items[2].itemName, 'FJM Trà thái');
  assert.equal(items[2].needTier, 'wants');
  assert.equal(items.reduce((s, x) => s + x.lineTotalVnd, 0), 106_500);

  const mixedReceipt = [
    'SIÊU THỊ FUJIMART',
    'PHIẾU TÍNH TIỀN',
    '100001 Lavie+Kiềm Nước khoáng chai 5L 25.000',
    '100002 Nước rửa chén Sunlight 38.000',
    '100003 Khẩu trang y tế 4 lớp 35.000',
    '100004 FJM Trà thái 15.000',
    'Tổng cộng: 113.000 VND',
  ].join('\n');

  const mixedItems = parseReceiptLineItems(mixedReceipt, 113_000);
  assert.equal(mixedItems.length, 4);
  assert.deepEqual(
    mixedItems.map((i) => i.category),
    ['Ăn uống', 'Mua sắm', 'Sức khỏe', 'Ăn uống'],
  );
  assert.deepEqual(
    mixedItems.map((i) => i.lineTotalVnd),
    [25_000, 38_000, 35_000, 15_000],
  );
});

test('M0 Unit: Outlier guard (50M OCR typo) + 4-issue hygiene scan + SQL CTE guardrails', () => {
  const scan = detectOutlierAndQualityIssues(
    [
      { id: 'e1', date: '2026-11-01', kind: 'expense', amountVnd: 45_000, category: 'Ăn uống', description: 'Cơm trưa', accountId: 'bank' },
      { id: 'e2', date: '2026-11-05', kind: 'expense', amountVnd: 55_000, category: 'Ăn uống', description: 'Phở sáng', accountId: 'bank' },
      { id: 'e3', date: '2026-11-08', kind: 'expense', amountVnd: 50_000_000, category: 'Ăn uống', description: 'Highlands Coffee bị nhầm 0', accountId: 'bank' },
      { id: 'e4', date: '2026-11-10', kind: 'expense', amountVnd: 90_000, category: 'Đi lại', description: 'GRAB*A-123 đi họp', accountId: 'bank' },
      { id: 'e5', date: '2026-11-11', kind: 'expense', amountVnd: 90_000, category: 'Đi lại', description: 'GRAB*A-123 trùng nguồn', accountId: 'bank' },
      { id: 'e6', date: '2026-11-12', kind: 'expense', amountVnd: 65_000, category: 'Chưa phân loại', description: 'HL COFFEE buổi chiều', accountId: 'bank' },
    ],
    { monthlyIncomeVnd: 30_000_000, clockIso: '2026-11-25T10:00:00Z' },
  );

  assert.equal(scan.summaryByType.ocr_outlier, 1);
  assert.equal(scan.summaryByType.possible_duplicate, 1);
  assert.ok(scan.summaryByType.dirty_merchant >= 2);
  assert.equal(scan.summaryByType.uncategorized, 1);
  const outlier = scan.issues.find((i) => i.type === 'ocr_outlier');
  assert.equal(outlier?.eventId, 'e3');
  assert.equal(outlier?.suggestedAmountVnd, 50_000);

  assert.match(LEDGER_VIEW_DDL, /receipt_line_items AS/);
  assert.equal(validateSafeLedgerSql('SELECT item_name, category, line_total_vnd FROM receipt_line_items ORDER BY line_no').valid, true);
  assert.equal(validateSafeLedgerSql('SELECT * FROM fw_commerce.receipt_line_items').valid, false);
  assert.equal(validateSafeLedgerSql('SELECT * FROM fw_ai.ai_audit_trail').valid, false);
});

test('M0 Integration (PostgreSQL 16): 017_momo_ai_core migration, OCR line-items CTE & Hygiene Scan/Apply/Undo/Learn HTTP endpoints', async (t) => {
  if (process.platform !== 'win32' && process.env.FINWEAVE_PG_INTEGRATION !== '1') {
    t.skip('Embedded PostgreSQL test targets Windows runtime');
    return;
  }

  const label = 'm0-hygiene-' + Date.now();
  const cluster = await startCluster(label);
  const userPool = new Pool({ connectionString: cluster.configs.user.databaseUrl, max: 4 });
  userPool.on('error', () => {});
  const mails: any[] = [];
  const fujimartOcrText = [
    'SIÊU THỊ FUJIMART',
    'PHIẾU TÍNH TIỀN',
    'Ngày hóa đơn: 21/11/2026 17:45',
    'Số GD: FJM20261121009',
    '100001 Lavie+Ki6rn Nddc khoång chai 5L 25.000',
    '100002 Nước rửa chén Sunlight 38.000',
    '100003 FJM Trå thåi 15.000',
    '100004 Khẩu trang y tế 4 lớp 28.500',
    'Tổng cộng: 106.500 VND',
    'VnPay: 106.500 VND',
  ].join('\n');

  const pngBytes = Buffer.alloc(64, 0);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]).copy(pngBytes);

  const app = await buildApp(
    cluster.configs.user,
    userPool,
    { async send(m) { mails.push(m); } },
    () => {},
    {
      recognizeScreenshot: async () => ({
        text: fujimartOcrText,
        language: 'vi',
        engine: 'synthetic-m0-ocr',
      }),
    },
  );

  try {
    // 1. Verify 017 tables & RLS exist
    const tableCheck = await cluster.admin.query(
      `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema IN ('fw_commerce', 'fw_ai')`,
    );
    assert.equal(tableCheck.rows[0].n, 14);

    // 2. Register & authenticate owner + create workspace + bank account
    const path = (op: string) => Object.entries(contract.paths).find(([, v]: any) => v.post?.operationId === op)![0];
    const webHeaders = (cookie = '', csrf = '') => ({
      'x-fw-contract-revision': revision,
      'content-type': 'application/json',
      'x-fw-client': 'web',
      origin: cluster.configs.user.origin,
      ...(cookie ? { cookie } : {}),
      ...(csrf ? { 'x-fw-csrf': csrf } : {}),
    });
    const callOp = async (
      op: string,
      input: any,
      auth: Record<string, string>,
      workspaceId: string | null,
      expectedVersion: number | null,
      previewToken: string | null = null,
      expectedObjectVersions: Record<string, number> = {},
    ) => {
      const hasMutation = contract.components.schemas[op + 'Request'].properties.mutation.type !== 'null';
      const body = {
        contractVersion: '2.0.0',
        requestId: token(),
        operationId: op,
        workspaceId,
        input,
        mutation: hasMutation
          ? { idempotencyKey: token(), expectedWorkspaceVersion: expectedVersion, expectedObjectVersions, previewToken }
          : null,
      };
      const res = await app.inject({ method: 'POST', url: path(op), headers: { ...webHeaders(), ...auth }, payload: body });
      return { status: res.statusCode, json: res.json() as any, headers: res.headers };
    };

    const password = 'SyntheticPassword2026!';
    const reg = await callOp('registerIdentity', { email: 'm0@finweave.test', name: 'M0 User', password, passwordConfirmation: password, syntheticAcknowledgement: true, installationPublicKey: null }, {}, null, null);
    assert.equal(reg.status, 200);
    const ver = await callOp('verifyIdentityChallenge', { challengeId: reg.json.data.challengeId, code: mails.at(-1).code }, {}, null, null);
    assert.equal(ver.status, 200);
    const setCookies = ver.headers['set-cookie'] as string[];
    const cookie = setCookies.map((x) => x.split(';')[0]).join('; ');
    const csrf = setCookies[1].split(';')[0].split('=')[1];
    const auth = webHeaders(cookie, csrf);

    const ws = await callOp('createWorkspace', { trackingStart: '2026-01-01', currency: 'VND', timezone: 'Asia/Ho_Chi_Minh' }, auth, null, null);
    assert.equal(ws.status, 200, JSON.stringify(ws.json));
    const wsId = ws.json.data.id;
    let wsVer: number = ws.json.data.version ?? ws.json.workspaceVersion ?? 0;

    const accInput = { name: 'TPBank Chính', kind: 'bank', opening: { value: '10000000', currency: 'VND' }, openingDate: '2026-01-01' };
    const accPrev = await callOp('previewMutation', { operationId: 'createAccount', input: accInput, expectedWorkspaceVersion: wsVer, expectedObjectVersions: {} }, auth, wsId, wsVer);
    assert.equal(accPrev.status, 200, JSON.stringify(accPrev.json));
    const acc = await callOp('createAccount', accInput, auth, wsId, wsVer, accPrev.json.data.previewToken);
    assert.equal(acc.status, 200, JSON.stringify(acc.json));
    const accountId = acc.json.data.affectedIds[0];
    wsVer = acc.json.workspaceVersion ?? acc.json.data.workspaceVersion;

    // CON-L02: chưa có bản ghi đồng ý là chưa đồng ý; người dùng tự cho phép đọc ảnh hóa đơn trước khi quét.
    const consentRes = await app.inject({ method: 'POST', url: '/v2/privacy/consents', headers: auth, payload: { workspaceId: wsId, purposes: ['ocr_receipts', 'age_18_plus'] } });
    assert.equal(consentRes.statusCode, 200, consentRes.body);

    // 3. Scan + Save FujiMart screenshot -> persists multi-category receipt_line_items + queryable via CTE
    const scanRes = await callOp('scanScreenshot', { accountId, mimeType: 'image/png', imageBase64: pngBytes.toString('base64') }, auth, wsId, null);
    assert.equal(scanRes.status, 200, JSON.stringify(scanRes.json));
    const scanRow = scanRes.json.data.rows[0];
    const saveRes = await callOp(
      'saveScreenshot',
      {
        scanId: scanRes.json.data.id,
        mode: 'reviewed',
        rows: [
          {
            index: scanRow.index,
            amount: scanRow.amount,
            kind: 'expense',
            date: scanRow.date,
            time: scanRow.time,
            description: scanRow.description,
            reference: scanRow.reference,
            bankAccount: scanRow.bankAccount,
            bank: scanRow.bank,
            category: 'Ăn uống',
          },
        ],
      },
      auth,
      wsId,
      wsVer,
    );
    assert.equal(saveRes.status, 200, JSON.stringify(saveRes.json));
    wsVer = saveRes.json.workspaceVersion ?? wsVer + 1;

    const lineItemsCheck = await unitOfWork(userPool, async (tx) => {
      await tx.context(ver.json.data.session.subjectId, wsId);
      return executeScopedLedgerSql(tx, wsId, 'SELECT line_no, item_name, category, line_total_vnd FROM receipt_line_items ORDER BY line_no');
    });
    assert.equal(lineItemsCheck.rows.length, 4);
    assert.deepEqual(
      lineItemsCheck.rows.map((r) => r.category),
      ['Ăn uống', 'Mua sắm', 'Ăn uống', 'Sức khỏe'],
    );

    // 4. Create dirty uncategorized Grab event -> hygiene-scan -> hygiene-apply -> hygiene-undo -> merchant-learn
    const dirtyInput = {
      kind: 'expense',
      amount: { value: '95000', currency: 'VND' },
      date: '2026-11-22',
      accountId,
      description: 'GRAB*A-123 Chuyen xe som',
      category: 'Chưa phân loại',
      posting: 'posted',
      reference: null,
    };
    const accState = await callOp('getAccount', { id: accountId }, auth, wsId, null);
    assert.equal(accState.status, 200, JSON.stringify(accState.json));
    const accVer: number = accState.json.data.version;
    wsVer = accState.json.workspaceVersion ?? wsVer;

    const dirtyPrev = await callOp('previewMutation', { operationId: 'createEvent', input: dirtyInput, expectedWorkspaceVersion: wsVer, expectedObjectVersions: { [accountId]: accVer } }, auth, wsId, wsVer);
    assert.equal(dirtyPrev.status, 200, JSON.stringify(dirtyPrev.json));
    const dirtyEv = await callOp('createEvent', dirtyInput, auth, wsId, wsVer, dirtyPrev.json.data.previewToken, { [accountId]: accVer });
    assert.equal(dirtyEv.status, 200, JSON.stringify(dirtyEv.json));
    const dirtyEventId = dirtyEv.json.data.affectedIds.find((id: string) => id !== accountId);

    const scanHttp = await app.inject({
      method: 'POST',
      url: '/v2/ai/hygiene-scan',
      headers: auth,
      payload: { workspaceId: wsId },
    });
    assert.equal(scanHttp.statusCode, 200);
    const scanData = scanHttp.json() as any;
    assert(scanData.summaryByType.dirty_merchant >= 1);
    assert(scanData.summaryByType.uncategorized >= 1);

    const applyHttp = await app.inject({
      method: 'POST',
      url: '/v2/ai/hygiene-apply',
      headers: auth,
      payload: {
        workspaceId: wsId,
        actions: [{ type: 'update_category', eventId: dirtyEventId, category: 'Đi lại' }],
      },
    });
    assert.equal(applyHttp.statusCode, 200);
    const applyData = applyHttp.json() as any;
    assert.equal(applyData.appliedCount, 1);
    assert.equal(applyData.undoAvailable, true);

    const undoHttp = await app.inject({
      method: 'POST',
      url: '/v2/ai/hygiene-undo',
      headers: auth,
      payload: { workspaceId: wsId, auditId: applyData.auditId },
    });
    assert.equal(undoHttp.statusCode, 200);
    assert.equal((undoHttp.json() as any).undone, true);

    const learnHttp = await app.inject({
      method: 'POST',
      url: '/v2/ai/merchant-learn',
      headers: auth,
      payload: {
        workspaceId: wsId,
        rawPattern: 'GRAB*A-123',
        canonicalName: 'GrabCar Cá nhân',
        defaultCategory: 'Đi lại',
        needTier: 'needs',
      },
    });
    assert.equal(learnHttp.statusCode, 200);
    assert.equal((learnHttp.json() as any).rule.canonicalName, 'GrabCar Cá nhân');
  } finally {
    await app.close();
    await userPool.end();
    await cluster.stop();
    if (existsSync(cluster.dir)) {
      await rm(cluster.dir, { recursive: true, force: true }).catch(() => {});
    }
  }
});
