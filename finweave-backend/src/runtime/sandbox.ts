// M04-T01 (FR-DEMO-01, FR-DEMO-02): Khoi tao workspace dung thu rieng biet (is_sandbox=true)
// voi du lieu mau 3 thang F-MOMO-DEMO, F-BASE (chi tai khoan), hoac F-EMPTY (trong hoan toan).
import type { Config } from './config.ts';
import type { ConsentPurpose } from './data-governance.ts';
import { posting } from '../engine/posting.ts';
import { eventRevision, group, history, opening } from './finance-store.ts';
import { safeSubquery, type Tx } from './uow.ts';

export const SANDBOX_SCENARIOS = ['F-MOMO-DEMO', 'F-BASE', 'F-EMPTY'] as const;
export type SandboxScenario = (typeof SANDBOX_SCENARIOS)[number];

export const SANDBOX_IP_RATE_LIMIT = 30;
export const SANDBOX_IP_RATE_WINDOW_S = 300;
export const SANDBOX_GLOBAL_RATE_LIMIT = 300;
export const SANDBOX_GLOBAL_RATE_WINDOW_S = 3600;
export const SANDBOX_IDLE_TTL_MS = 4 * 3600_000;
export const SANDBOX_ABSOLUTE_TTL_MS = 24 * 3600_000;

export const DEFAULT_SANDBOX_CONSENTS: readonly ConsentPurpose[] = [
  'transaction_analysis',
  'ocr_receipts',
  'personalized_advice', // M04-T06: dữ liệu mẫu, để Khoảnh khắc 3 chấm được khả năng chi trả
];

const ALLOWED_SANDBOX_CONSENTS = new Set<ConsentPurpose>([
  'transaction_analysis',
  'ocr_receipts',
  'semantic_memory_rag',
  'price_watch_alerts',
  'personalized_advice',
  'voice_recording',
  'age_18_plus', // CON-V03: màn vào dữ liệu mẫu cũng hỏi xác nhận đủ 18 tuổi
]);

export function normalizeSandboxConsents(raw: unknown): ConsentPurpose[] {
  if (!Array.isArray(raw)) return [...DEFAULT_SANDBOX_CONSENTS];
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

  await tx.query(
    `INSERT INTO fw_finance.workspaces(id, subject_id, tracking_start, is_sandbox) VALUES ($1,$2,$3,true)`,
    [workspaceId, subjectId, trackingStart],
  );
  await tx.context(subjectId, workspaceId);
  await tx.query(
    `INSERT INTO fw_async.schedules(workspace_id, next_due_at) VALUES ($1, clock_timestamp() + interval '18 hours') ON CONFLICT DO NOTHING`,
    [workspaceId],
  );

  await safeSubquery(
    tx,
    'sandbox_ai_settings_default',
    async () => {
      await tx.query(
        `INSERT INTO fw_commerce.user_finance_profile(workspace_id, ai_permission_tier)
         VALUES ($1, 'co_pilot')
         ON CONFLICT (workspace_id) DO UPDATE SET ai_permission_tier = EXCLUDED.ai_permission_tier, updated_at = clock_timestamp()`,
        [workspaceId],
      );
    },
    undefined,
  );

  if (scenario !== 'F-EMPTY') {
    const actorLike = { identity, session: { id: 'sandbox-seed' }, now, recovery, bearer: null };
    const accBank = 'acc-momo-tcb';
    const accWallet = 'acc-momo-wallet';
    await tx.query(`INSERT INTO fw_finance.accounts(workspace_id, id, payload) VALUES ($1,$2,$3::jsonb)`, [
      workspaceId,
      accBank,
      JSON.stringify({
        name: 'Techcombank Chính',
        kind: 'bank',
        opening: { value: '35000000', currency: 'VND' },
        openingDate: trackingStart,
        archived: false,
      }),
    ]);
    await opening(tx, actorLike, workspaceId, accBank, {
      opening: { value: '35000000', currency: 'VND' },
      openingDate: trackingStart,
    });
    await tx.query(`INSERT INTO fw_finance.accounts(workspace_id, id, payload) VALUES ($1,$2,$3::jsonb)`, [
      workspaceId,
      accWallet,
      JSON.stringify({
        name: 'Ví MoMo Demo',
        kind: 'wallet',
        opening: { value: '8500000', currency: 'VND' },
        openingDate: trackingStart,
        archived: false,
      }),
    ]);
    await opening(tx, actorLike, workspaceId, accWallet, {
      opening: { value: '8500000', currency: 'VND' },
      openingDate: trackingStart,
    });

    if (scenario === 'F-MOMO-DEMO') {
      const seedEvents: Array<{
        id: string;
        kind: 'income' | 'expense';
        accountId: string;
        amount: string;
        date: string;
        category: string;
        desc: string;
      }> = [
        { id: 'mm-sal-1', kind: 'income', accountId: accBank, amount: '32000000', date: daysAgo(62), category: 'Thu nhập', desc: 'Lương tháng trước · Công ty TechCorp' },
        { id: 'mm-sal-2', kind: 'income', accountId: accBank, amount: '32000000', date: daysAgo(32), category: 'Thu nhập', desc: 'Lương tháng · Công ty TechCorp' },
        { id: 'mm-sal-3', kind: 'income', accountId: accBank, amount: '33500000', date: daysAgo(3), category: 'Thu nhập', desc: 'Lương tháng này · Công ty TechCorp' },
        { id: 'mm-evn-1', kind: 'expense', accountId: accWallet, amount: '680000', date: daysAgo(58), category: 'Hóa đơn', desc: 'Thanh toán tiền điện EVN Hà Nội' },
        { id: 'mm-evn-2', kind: 'expense', accountId: accWallet, amount: '710000', date: daysAgo(28), category: 'Hóa đơn', desc: 'Thanh toán tiền điện EVN Hà Nội' },
        { id: 'mm-evn-3', kind: 'expense', accountId: accWallet, amount: '965000', date: daysAgo(1), category: 'Hóa đơn', desc: 'Thanh toán tiền điện EVN Hà Nội (Tăng đột biến)' },
        { id: 'mm-cafe-1', kind: 'expense', accountId: accWallet, amount: '55000', date: daysAgo(4), category: 'Cà phê', desc: 'Highlands Coffee sáng làm việc' },
        { id: 'mm-cafe-2', kind: 'expense', accountId: accWallet, amount: '65000', date: daysAgo(2), category: 'Cà phê', desc: 'Phúc Long Trà sữa & Cà phê meetup' },
        { id: 'MM-FJM-01', kind: 'expense', accountId: accWallet, amount: '107000', date: daysAgo(6), category: 'Ăn uống', desc: 'Siêu thị FujiMart · Hóa đơn 6 món' },
      ];
      for (const ev of seedEvents) {
        const payload = {
          kind: ev.kind,
          amount: { value: ev.amount, currency: 'VND' },
          date: ev.date,
          accountId: ev.accountId,
          description: ev.desc,
          category: ev.category,
          posting: 'posted',
          reconciliation: 'clear',
          reference: null,
        };
        await eventRevision(tx, workspaceId, ev.id, 0, payload);
        await group(tx, workspaceId, ev.id, 0, posting(payload));
        await history(tx, actorLike, workspaceId, ev.id, 0, 'sandboxSeed');
      }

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

      await safeSubquery(
        tx,
        'sandbox_fjm_lines',
        async () => {
          const lines = [
            ['Lavie+Kiềm Nước khoáng 5L', 'Ăn uống', 'needs', 22000],
            ['Vietcoco Nước dừa 330ml', 'Ăn uống', 'needs', 14500],
            ['FJM Trà thái', 'Ăn uống', 'wants', 18000],
            ['COOL AIR Bạc hà', 'Ăn uống', 'wants', 12000],
            ['FJM Trà bí đao hạt chia', 'Ăn uống', 'wants', 16000],
            ['Bánh quy nhân socola', 'Ăn uống', 'wants', 24500],
          ] as const;
          for (let idx = 0; idx < lines.length; idx++) {
            const [itemName, cat, tier, total] = lines[idx];
            await tx.query(
              `INSERT INTO fw_commerce.receipt_line_items(workspace_id, id, event_id, line_no, item_name, normalized_item, category, need_tier, quantity, unit_price_vnd, line_total_vnd)
               VALUES ($1,$2,$3,$4,$5,$6,$7,$8,1,$9,$9) ON CONFLICT DO NOTHING`,
              [workspaceId, `fjm-sb-${idx + 1}`, 'MM-FJM-01', idx + 1, itemName, itemName.toLowerCase(), cat, tier, total],
            );
          }
        },
        undefined,
      );
    }
  }

  await tx.query(`UPDATE fw_finance.workspaces SET version = version + 1 WHERE id = $1`, [workspaceId]);
  // Run deferred ledger seal checks while fw.workspace still points to the sandbox workspace.
  await tx.query('SET CONSTRAINTS ALL IMMEDIATE');
  return { workspaceId, scenario };
}
