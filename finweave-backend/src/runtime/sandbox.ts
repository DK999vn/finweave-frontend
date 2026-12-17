// M04-T01 (FR-DEMO-01, FR-DEMO-02): Khoi tao workspace dung thu rieng biet (is_sandbox=true)
// voi du lieu mau 3 thang F-MOMO-DEMO, F-BASE (chi tai khoan), hoac F-EMPTY (trong hoan toan).
import type { Config } from './config.ts';
import type { ConsentPurpose } from './data-governance.ts';
import { assertBalanced, posting } from '../engine/posting.ts';
import { token } from './crypto.ts';
import { safeSubquery, type Tx } from './uow.ts';

export const SANDBOX_SCENARIOS = ['F-MOMO-DEMO', 'F-BASE', 'F-EMPTY'] as const;
export type SandboxScenario = (typeof SANDBOX_SCENARIOS)[number];

export const SANDBOX_IP_RATE_LIMIT = 30;
export const SANDBOX_IP_RATE_WINDOW_S = 300;
export const SANDBOX_GLOBAL_RATE_LIMIT = 300;
export const SANDBOX_GLOBAL_RATE_WINDOW_S = 3600;
export const SANDBOX_IDLE_TTL_MS = 4 * 3600_000;
export const SANDBOX_ABSOLUTE_TTL_MS = 24 * 3600_000;

export const DEFAULT_SANDBOX_CONSENTS: readonly ConsentPurpose[] = [];

const ALLOWED_SANDBOX_CONSENTS = new Set<ConsentPurpose>([
  'transaction_analysis',
  'ocr_receipts',
  'semantic_memory_rag',
  'ai_memory',
  'price_watch_alerts',
  'personalized_advice',
  'voice_recording',
  'analytics_per_user',
  'age_18_plus', // CON-V03: màn vào dữ liệu mẫu cũng hỏi xác nhận đủ 18 tuổi
]);

export function normalizeSandboxConsents(raw: unknown): ConsentPurpose[] {
  if (!Array.isArray(raw)) return [];
  const filtered = raw.filter(
    (item): item is ConsentPurpose => typeof item === 'string' && ALLOWED_SANDBOX_CONSENTS.has(item as ConsentPurpose),
  );
  return [...new Set(filtered)];
}

export function isSandboxEnabled(config: Pick<Config, 'mode' | 'local'>, env: NodeJS.ProcessEnv = process.env): boolean {
  const flag = env.FW_ENABLE_DEMO_SANDBOX?.trim().toLowerCase();
  return flag === '1' || flag === 'true' || config.mode === 'synthetic-local' || (config.mode !== 'production' && config.local === true);
}

export function normalizeSandboxScenario(raw: unknown): SandboxScenario {
  if (typeof raw === 'string' && (SANDBOX_SCENARIOS as readonly string[]).includes(raw)) {
    return raw as SandboxScenario;
  }
  return 'F-MOMO-DEMO';
}

export interface SandboxSeedEvent {
  id: string;
  kind: 'income' | 'expense';
  accountId: string;
  amount: string;
  date: string;
  category: string;
  desc: string;
}

/**
 * Giao dịch mẫu theo tháng dương lịch (giờ Việt Nam): hai tháng trước có đủ một tháng chi tiêu,
 * tháng này có các khoản đến hôm nay. Khoản `always` luôn có mặt (dồn về hôm nay nếu chưa tới ngày),
 * để câu "Tháng này mình tiêu ăn uống bao nhiêu?" không ra 0 vào đầu tháng. Không tạo giao dịch tương lai.
 */
export function buildSandboxSeedEvents(now: number, accBank: string, accWallet: string): SandboxSeedEvent[] {
  const vn = new Date(now + 7 * 3600000);
  const y = vn.getUTCFullYear();
  const m = vn.getUTCMonth();
  const todayDay = vn.getUTCDate();
  const dateOf = (monthOffset: number, day: number) =>
    new Date(Date.UTC(y, m + monthOffset, monthOffset === 0 ? Math.min(day, todayDay) : day)).toISOString().slice(0, 10);
  // [khóa, ngày trong tháng, loại, tài khoản, danh mục, mô tả, số tiền tháng -2/-1/0, luôn có trong tháng này]
  const W = accWallet;
  const B = accBank;
  const template: Array<[string, number, 'income' | 'expense', string, string, string, [number, number, number], boolean?]> = [
    ['sal', 1, 'income', B, 'Thu nhập', 'Lương · Công ty TechCorp', [32_000_000, 32_000_000, 33_500_000], true],
    ['rent', 2, 'expense', B, 'Nhà ở', 'Tiền thuê căn hộ', [6_500_000, 6_500_000, 6_500_000]],
    ['pho', 2, 'expense', W, 'Ăn uống', 'Phở Thìn trưa', [45_000, 50_000, 45_000], true],
    ['cafe1', 3, 'expense', W, 'Cà phê', 'Highlands Coffee sáng làm việc', [55_000, 55_000, 59_000], true],
    ['evn', 5, 'expense', B, 'Hóa đơn', 'Thanh toán tiền điện EVN Hà Nội', [680_000, 710_000, 965_000]],
    ['fjm', 6, 'expense', W, 'Ăn uống', 'Siêu thị FujiMart · Hóa đơn 6 món', [185_000, 162_000, 107_000], true],
    ['grab1', 7, 'expense', W, 'Đi lại', 'Grab đi làm', [85_000, 92_000, 88_000]],
    ['cafe2', 8, 'expense', W, 'Cà phê', 'Phúc Long Trà sữa & Cà phê meetup', [65_000, 65_000, 69_000]],
    ['com', 9, 'expense', W, 'Ăn uống', 'Cơm trưa văn phòng', [55_000, 55_000, 60_000]],
    ['vnpt', 10, 'expense', B, 'Hóa đơn', 'Cước Internet VNPT', [220_000, 250_000, 250_000]],
    ['grabfood', 13, 'expense', W, 'Ăn uống', 'GrabFood bữa tối', [135_000, 148_000, 156_000]],
    ['netflix', 14, 'expense', B, 'Giải trí', 'Netflix gói Premium', [260_000, 260_000, 260_000]],
    ['cafe3', 15, 'expense', W, 'Cà phê', 'Highlands Coffee cuối tuần', [59_000, 59_000, 65_000]],
    ['lau', 17, 'expense', W, 'Ăn uống', 'Lẩu cuối tuần cùng bạn', [420_000, 380_000, 450_000]],
    ['xang', 19, 'expense', W, 'Đi lại', 'Đổ xăng', [80_000, 80_000, 85_000]],
    ['bun', 22, 'expense', W, 'Ăn uống', 'Bún chả Hàng Mành', [50_000, 50_000, 55_000]],
    ['cafe4', 24, 'expense', W, 'Cà phê', 'The Coffee House', [49_000, 49_000, 55_000]],
    ['cho', 26, 'expense', W, 'Ăn uống', 'Đi chợ cuối tuần', [260_000, 240_000, 275_000]],
  ];
  // [tháng lệch, khóa, ngày, danh mục, mô tả, số tiền] — khoản phát sinh một lần, trả từ tài khoản ngân hàng.
  const extras: Array<[number, string, number, string, string, number]> = [
    [-3, 'vnpt', 10, 'Hóa đơn', 'Cước Internet VNPT', 220_000],
    [-2, 'uniqlo', 20, 'Mua sắm', 'Áo khoác Uniqlo', 690_000],
    [-1, 'shopee', 12, 'Mua sắm', 'Shopee · Đồ gia dụng', 350_000],
    [-1, 'pharmacity', 21, 'Sức khỏe', 'Pharmacity · Thuốc cảm', 150_000],
    [-1, 'cgv', 16, 'Giải trí', 'CGV xem phim', 180_000],
  ];
  const events: SandboxSeedEvent[] = [];
  for (const offset of [-2, -1, 0]) {
    for (const [key, day, kind, accountId, category, desc, amounts, always] of template) {
      if (offset === 0 && day >= todayDay && !always) continue;
      // Biên lai FujiMart tháng này giữ id cũ: receipt_line_items trỏ tới 'MM-FJM-01'.
      const id = key === 'fjm' && offset === 0 ? 'MM-FJM-01' : `mm-${key}-${offset + 3}`;
      const note = key === 'evn' && offset === 0 ? `${desc} (Tăng đột biến)` : desc;
      events.push({ id, kind, accountId, amount: String(amounts[offset + 2]), date: dateOf(offset, day), category, desc: note });
    }
  }
  for (const [offset, key, day, category, desc, amount] of extras) {
    events.push({ id: `mm-${key}-${offset + 3}`, kind: 'expense', accountId: B, amount: String(amount), date: dateOf(offset, day), category, desc });
  }
  return events;
}

export async function seedSandboxWorkspace(
  tx: Tx,
  opts: {
    subjectId: string;
    workspaceId: string;
    identity: any;
    now: number;
    recovery: number;
    scenario?: SandboxScenario;
  },
): Promise<{ workspaceId: string; scenario: SandboxScenario }> {
  const scenario = normalizeSandboxScenario(opts.scenario);
  const { subjectId, workspaceId, identity, now, recovery } = opts;
  const today = new Date(now + 7 * 3600000).toISOString().slice(0, 10);
  const daysAgo = (d: number) => new Date(now + 7 * 3600000 - d * 86_400_000).toISOString().slice(0, 10);
  const trackingStart = daysAgo(120);

  // Đặt RLS context trước khi chèn tài khoản/giao dịch; workspaces chỉ kiểm fw.subject.
  await tx.context(subjectId, workspaceId);
  await tx.query(
    `INSERT INTO fw_finance.workspaces(id, subject_id, tracking_start, is_sandbox) VALUES ($1,$2,$3,true)`,
    [workspaceId, subjectId, trackingStart],
  );
  await tx.query(
    `INSERT INTO fw_async.schedules(workspace_id, next_due_at) VALUES ($1, clock_timestamp() + interval '18 hours') ON CONFLICT DO NOTHING`,
    [workspaceId],
  );

  if (scenario !== 'F-EMPTY') {
    const accBank = 'acc-momo-tcb';
    const accWallet = 'acc-momo-wallet';
    const accIds = [accBank, accWallet];
    const accPayloads = [
      JSON.stringify({
        name: 'Techcombank Chính',
        kind: 'bank',
        opening: { value: '35000000', currency: 'VND' },
        openingDate: trackingStart,
        archived: false,
      }),
      JSON.stringify({
        name: 'Ví MoMo Demo',
        kind: 'wallet',
        opening: { value: '8500000', currency: 'VND' },
        openingDate: trackingStart,
        archived: false,
      }),
    ];
    await tx.query(
      `INSERT INTO fw_finance.accounts(workspace_id, id, payload)
       SELECT $1, u.id, u.payload::jsonb FROM unnest($2::text[], $3::text[]) AS u(id, payload)`,
      [workspaceId, accIds, accPayloads],
    );

    const ledgerMap = new Map<string, { accountId: string | null; purpose: string }>([
      [`asset:${accBank}`, { accountId: accBank, purpose: 'asset' }],
      [`asset:${accWallet}`, { accountId: accWallet, purpose: 'asset' }],
    ]);
    const eventIds: string[] = [];
    const eventPayloads: string[] = [];
    const groupIds: string[] = [];
    const groupEventIds: string[] = [];
    const lineGroupIds: string[] = [];
    const lineNos: number[] = [];
    const lineLedgers: string[] = [];
    const lineAmounts: string[] = [];
    const histIds: string[] = [];
    const histObjIds: string[] = [];
    const histPayloads: string[] = [];
    const nowIso = new Date(now).toISOString();
    const actorId = identity.id;

    const pushHistory = (objId: string, action: string) => {
      const hid = token();
      histIds.push(hid);
      histObjIds.push(objId);
      histPayloads.push(
        JSON.stringify({ id: hid, at: nowIso, action, reason: null, actorId, version: 0, evidenceIds: [] }),
      );
    };

    const enqueueEvent = (eid: string, payload: Record<string, unknown>, histAction: string) => {
      const lines = posting(payload as any);
      assertBalanced(lines);
      const gid = token();
      eventIds.push(eid);
      eventPayloads.push(JSON.stringify(payload));
      groupIds.push(gid);
      groupEventIds.push(eid);
      for (let idx = 0; idx < lines.length; idx++) {
        const line = lines[idx];
        if (line.ledger.startsWith('counter:') && !ledgerMap.has(line.ledger)) {
          ledgerMap.set(line.ledger, { accountId: null, purpose: line.ledger.slice(8) });
        }
        lineGroupIds.push(gid);
        lineNos.push(idx);
        lineLedgers.push(line.ledger);
        lineAmounts.push(String(line.amount));
      }
      pushHistory(eid, histAction);
    };

    for (const [accId, openVal] of [
      [accBank, '35000000'],
      [accWallet, '8500000'],
    ] as const) {
      const openEid = token();
      enqueueEvent(
        openEid,
        {
          kind: 'opening',
          amount: { value: openVal, currency: 'VND' },
          date: trackingStart,
          accountId: accId,
          description: 'Opening declaration',
          category: 'opening',
          posting: 'posted',
          reference: null,
        },
        'opening',
      );
      pushHistory(accId, 'createAccount');
    }

    if (scenario === 'F-MOMO-DEMO') {
      const seedEvents = buildSandboxSeedEvents(now, accBank, accWallet);
      for (const ev of seedEvents) {
        enqueueEvent(
          ev.id,
          {
            kind: ev.kind,
            amount: { value: ev.amount, currency: 'VND' },
            date: ev.date,
            accountId: ev.accountId,
            description: ev.desc,
            category: ev.category,
            posting: 'posted',
            reconciliation: 'clear',
            reference: null,
          },
          'sandboxSeed',
        );
      }
    }

    const ledgerIds: string[] = [];
    const ledgerAccIds: Array<string | null> = [];
    const ledgerPurposes: string[] = [];
    for (const [lid, meta] of ledgerMap.entries()) {
      ledgerIds.push(lid);
      ledgerAccIds.push(meta.accountId);
      ledgerPurposes.push(meta.purpose);
    }

    await tx.query(
      `INSERT INTO fw_finance.ledger_accounts(workspace_id, id, account_id, purpose)
       SELECT $1, u.id, u.acc_id, u.purpose
       FROM unnest($2::text[], $3::text[], $4::text[]) AS u(id, acc_id, purpose)
       ON CONFLICT DO NOTHING`,
      [workspaceId, ledgerIds, ledgerAccIds, ledgerPurposes],
    );
    await tx.query(
      `INSERT INTO fw_finance.events(workspace_id, id, version, family, payload)
       SELECT $1, u.id, 0, u.id, u.payload::jsonb FROM unnest($2::text[], $3::text[]) AS u(id, payload)`,
      [workspaceId, eventIds, eventPayloads],
    );
    await tx.query(
      `INSERT INTO fw_finance.entry_groups(workspace_id, id, event_id, event_version, reversal_of)
       SELECT $1, u.id, u.eid, 0, NULL FROM unnest($2::text[], $3::text[]) AS u(id, eid)`,
      [workspaceId, groupIds, groupEventIds],
    );
    await tx.query(
      `INSERT INTO fw_finance.posting_lines(workspace_id, group_id, line_no, ledger_id, signed_amount, currency)
       SELECT $1, u.gid, u.lno, u.lid, u.amt::numeric, 'VND'
       FROM unnest($2::text[], $3::int[], $4::text[], $5::text[]) AS u(gid, lno, lid, amt)`,
      [workspaceId, lineGroupIds, lineNos, lineLedgers, lineAmounts],
    );
    await tx.query(
      `UPDATE fw_finance.entry_groups SET sealed = true WHERE workspace_id = $1 AND id = ANY($2::text[])`,
      [workspaceId, groupIds],
    );
    await tx.query(
      `INSERT INTO fw_finance.history(workspace_id, id, object_id, payload)
       SELECT $1, u.id, u.oid, u.payload::jsonb FROM unnest($2::text[], $3::text[], $4::text[]) AS u(id, oid, payload)`,
      [workspaceId, histIds, histObjIds, histPayloads],
    );

    if (scenario === 'F-MOMO-DEMO') {
      const month = today.slice(0, 7);
      await tx.query(`INSERT INTO fw_business.budgets(workspace_id, id, payload) VALUES ($1,$2,$3::jsonb)`, [
        workspaceId,
        `BUDGET_${month}`,
        JSON.stringify({
          // Cùng dạng với saveMonthlyBudgetInput (budget-contract.ts): số tiền là chuỗi số nguyên VND.
          month,
          income: '33500000',
          reserve: '5000000',
          accountIds: [accBank, accWallet],
          categories: [
            { category: 'Ăn uống', amount: '6000000' },
            { category: 'Hóa đơn', amount: '3000000' },
            { category: 'Cà phê', amount: '1200000' },
            { category: 'Nhà ở', amount: '7000000' },
            { category: 'Đi lại', amount: '1000000' },
            { category: 'Giải trí', amount: '1000000' },
            { category: 'Mua sắm', amount: '1500000' },
            { category: 'Sức khỏe', amount: '500000' },
          ],
        }),
      ]);

      await tx.query(`INSERT INTO fw_business.goals(workspace_id, id, payload) VALUES ($1,$2,$3::jsonb)`, [
        workspaceId,
        'goal-momo-house',
        JSON.stringify({
          name: 'Mua nhà 2 tỷ',
          target: { value: '2000000000', currency: 'VND' },
          due: '2031-11-01',
          status: 'active',
          // business-presentation.ts đọc accountId, amount.value, dayOfMonth; thiếu dayOfMonth thì ảnh chụp sai hợp đồng (503).
          contributionSchedule: {
            accountId: accBank,
            amount: { value: '10000000', currency: 'VND' },
            start: trackingStart,
            dayOfMonth: 5,
            skipMonths: [],
          },
        }),
      ]);
    }
  }

  await safeSubquery(
    tx,
    'sandbox_commerce_seed',
    async () => {
      await tx.query(
        `INSERT INTO fw_commerce.user_finance_profile(workspace_id, ai_permission_tier)
         VALUES ($1, 'co_pilot')
         ON CONFLICT (workspace_id) DO UPDATE SET ai_permission_tier = EXCLUDED.ai_permission_tier, updated_at = clock_timestamp()`,
        [workspaceId],
      );
      if (scenario === 'F-MOMO-DEMO') {
        const lines = [
          ['Lavie+Kiềm Nước khoáng 5L', 'Ăn uống', 'needs', 22000],
          ['Vietcoco Nước dừa 330ml', 'Ăn uống', 'needs', 14500],
          ['FJM Trà thái', 'Ăn uống', 'wants', 18000],
          ['COOL AIR Bạc hà', 'Ăn uống', 'wants', 12000],
          ['FJM Trà bí đao hạt chia', 'Ăn uống', 'wants', 16000],
          ['Bánh quy nhân socola', 'Ăn uống', 'wants', 24500],
        ] as const;
        await tx.query(
          `INSERT INTO fw_commerce.receipt_line_items(workspace_id, id, event_id, line_no, item_name, normalized_item, category, need_tier, quantity, unit_price_vnd, line_total_vnd)
           SELECT $1, u.id, 'MM-FJM-01', u.lno, u.name, u.norm, u.cat, u.tier, 1, u.total, u.total
           FROM unnest($2::text[], $3::int[], $4::text[], $5::text[], $6::text[], $7::text[], $8::int[])
             AS u(id, lno, name, norm, cat, tier, total)
           ON CONFLICT DO NOTHING`,
          [
            workspaceId,
            lines.map((_, idx) => `fjm-sb-${idx + 1}`),
            lines.map((_, idx) => idx + 1),
            lines.map((l) => l[0]),
            lines.map((l) => l[0].toLowerCase()),
            lines.map((l) => l[1]),
            lines.map((l) => l[2]),
            lines.map((l) => l[3]),
          ],
        );
      }
    },
    undefined,
  );

  await tx.query(`UPDATE fw_finance.workspaces SET version = version + 1 WHERE id = $1`, [workspaceId]);
  // Run deferred ledger seal checks while fw.workspace still points to the sandbox workspace.
  await tx.query('SET CONSTRAINTS ALL IMMEDIATE');
  return { workspaceId, scenario };
}
