// Agent v2: dựng thẻ đề xuất ghi (luật 10). Model chỉ ĐỀ XUẤT; ghi sổ chỉ xảy ra khi người dùng bấm Xác nhận
// (POST /v2/ai/tool-execute -> executeConfirmedToolCall). Tham số thẻ đúng dạng mà executeConfirmedToolCall đọc.
// Thẻ ghi mới không mang expectedWorkspaceVersion: một lượt có thể ra nhiều thẻ, xác nhận thẻ đầu làm đổi phiên bản
// và thẻ sau sẽ bị STALE_PROPOSAL dù không xung đột gì.
import { buildPlanAimToolProposal, buildProposalFromActionArgs, isNeedInput, type AiToolName, type ToolCallProposal } from '../ai-function-calling.ts';
import { computeGoalRoadmapAndWorkbook, type GoalRoadmapResult } from '../ai-planning-engine.ts';
import { fmtVnd, fmtVnDate, foldViText, vnTodayIso } from '../ai-routing-helpers.ts';
import { accountsOf, ledgerRows } from './ledger.ts';
import { changeTargetMismatch } from './guards.ts';

export const STANDARD_CATEGORIES = [
  'Ăn uống', 'Cà phê', 'Đi lại', 'Nhà ở', 'Hóa đơn', 'Mua sắm', 'Sức khỏe', 'Giải trí', 'Giáo dục',
  'Dịch vụ số', 'Gia đình & Bạn bè', 'Phí', 'Thu nhập', 'Đầu tư', 'Khác',
];

export type ProposalOutcome =
  | { kind: 'proposal'; proposal: ToolCallProposal; goalRoadmap?: GoalRoadmapResult }
  | { kind: 'need_input'; missingFields: string[]; prompt: string }
  | { kind: 'error'; error: string };

export interface ProposalCtx {
  facts: any;
  clockIso: string;
  question: string;
}

const MAX_AMOUNT = 10_000_000_000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const newId = (p: string) => `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export function workspaceCategories(facts: any): string[] {
  const used = ledgerRows(facts).map((r) => r.category).filter((c) => c && c !== 'Chưa phân loại');
  return [...new Set([...STANDARD_CATEGORIES, ...used])];
}

function pickCategory(facts: any, wanted: unknown): string | null {
  const w = foldViText(String(wanted ?? ''));
  if (!w) return null;
  return workspaceCategories(facts).find((c) => foldViText(c) === w) ?? null;
}

type AccountPick = { ok: true; account: { id: string; name: string } } | { ok: false; error: string };

/** Tìm tài khoản theo tên (bỏ dấu, chứa nhau). Không có tên thì lấy tài khoản đầu tiên (tài khoản chính). */
const NO_CASH_ACCOUNT =
  'Người dùng chưa có tài khoản Tiền mặt nên chưa ghi được lần rút này. Nói rõ: rút tiền mặt là chuyển nội bộ, không phải khoản chi, tổng tiền không đổi; hướng dẫn thêm tài khoản Tiền mặt ở mục Tài khoản rồi nhắn lại. Không hỏi chuyển vào tài khoản nào khác, không ghi thành khoản chi.';

export function pickAccount(facts: any, wanted: unknown): AccountPick {
  const accounts = accountsOf(facts);
  if (!accounts.length) return { ok: false, error: 'Workspace chưa có tài khoản nào.' };
  const w = foldViText(String(wanted ?? ''));
  if (!w) return { ok: true, account: accounts[0]! };
  const exact = accounts.filter((a) => foldViText(a.name) === w);
  const partial = exact.length ? exact : accounts.filter((a) => foldViText(a.name).includes(w) || w.includes(foldViText(a.name)));
  if (partial.length === 1) return { ok: true, account: partial[0]! };
  const list = accounts.map((a) => a.name).join(', ');
  return { ok: false, error: partial.length ? `Tên "${wanted}" khớp nhiều tài khoản (${partial.map((a) => a.name).join(', ')}).` : `Không có tài khoản "${wanted}". Tài khoản hiện có: ${list}.` };
}

function amountOf(v: unknown): number | null {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}

export interface TxItemArgs {
  kind?: unknown;
  amount_vnd?: unknown;
  account?: unknown;
  to_account?: unknown;
  category?: unknown;
  date?: unknown;
  description?: unknown;
}

/** Một khoản chi/thu/chuyển nội bộ. Thiếu số tiền thì trả need_input, không đoán; không có ngày là hôm nay. */
export function proposeTransactionItem(a: TxItemArgs, ctx: ProposalCtx): ProposalOutcome {
  const kind = a.kind === 'income' ? 'income' : a.kind === 'transfer' ? 'transfer' : 'expense';
  const description = String(a.description ?? '').trim().slice(0, 200);
  const amount = amountOf(a.amount_vnd);
  if (!amount) return { kind: 'need_input', missingFields: ['amountVnd'], prompt: `Khoản ${description || 'này'} bao nhiêu tiền?` };
  if (amount > MAX_AMOUNT) return { kind: 'error', error: `Số tiền ${amount} quá lớn; kiểm tra lại đơn vị (k = nghìn, củ/triệu = triệu).` };
  // Không nói ngày là hôm nay; ngày mơ hồ ("hôm trước") model phải hỏi lại bằng ask_user, không tới được đây.
  const date = String(a.date ?? '').trim() || vnTodayIso(ctx.clockIso);
  if (!ISO_DAY.test(date)) return { kind: 'need_input', missingFields: ['date'], prompt: `Khoản ${description || 'này'} vào ngày nào?` };
  if (date > vnTodayIso(ctx.clockIso)) return { kind: 'error', error: 'Ngày giao dịch không được ở tương lai.' };

  const from = pickAccount(ctx.facts, a.account);
  if (!from.ok) return { kind: 'error', error: from.error };
  const dateVn = fmtVnDate(date);

  if (kind === 'transfer') {
    const cash = /\b(?:tien mat|atm|cash)\b/.test(foldViText(`${ctx.question} ${String(a.to_account ?? '')}`));
    const toWanted = String(a.to_account ?? '').trim() || (cash ? 'Tiền mặt' : '');
    if (!toWanted) return { kind: 'need_input', missingFields: ['toAccountId'], prompt: 'Bạn chuyển sang tài khoản nào?' };
    const to = pickAccount(ctx.facts, toWanted);
    if (!to.ok) return { kind: 'error', error: cash && !accountsOf(ctx.facts).some((x) => x.kind === 'cash') ? NO_CASH_ACCOUNT : to.error };
    if (to.account.id === from.account.id) return { kind: 'error', error: 'Tài khoản nguồn và đích trùng nhau.' };
    const desc = description || `Chuyển từ ${from.account.name} sang ${to.account.name}`;
    return {
      kind: 'proposal',
      proposal: {
        id: newId('v2-xfer'),
        name: 'add_transaction',
        title: `Chuyển nội bộ: ${fmtVnd(amount)} (${from.account.name} → ${to.account.name})`,
        summary: `${desc} · ${fmtVnd(amount)} · ngày ${dateVn}. Tổng Tiền hiện có không đổi.`,
        requiresConfirmation: true,
        args: { accountId: from.account.id, toAccountId: to.account.id, kind: 'transfer', amountVnd: amount, category: 'Chuyển tiền', description: desc, date, source: 'chat' },
        impactPreview: [
          { label: 'Loại giao dịch', value: 'Chuyển nội bộ (2 chân)', tone: 'info' },
          { label: 'Tài khoản nguồn (-)', value: from.account.name, tone: 'warning' },
          { label: 'Tài khoản đích (+)', value: to.account.name, tone: 'positive' },
          { label: 'Số tiền', value: fmtVnd(amount), tone: 'info' },
          { label: 'Ngày', value: dateVn, tone: 'info' },
        ],
      },
    };
  }

  const category = pickCategory(ctx.facts, a.category) ?? (kind === 'income' && !a.category ? 'Thu nhập' : null);
  if (!category) return { kind: 'error', error: `Danh mục "${String(a.category ?? '')}" không có. Chọn một trong: ${workspaceCategories(ctx.facts).join(', ')}.` };
  const desc = description || category;
  return {
    kind: 'proposal',
    proposal: {
      id: newId('v2-tx'),
      name: 'add_transaction',
      title: `${kind === 'income' ? 'Ghi khoản thu' : 'Ghi khoản chi'}: ${fmtVnd(amount)} · ${desc}`,
      summary: `${desc} (${category}) · ${from.account.name} · ngày ${dateVn}.`,
      requiresConfirmation: true,
      args: { accountId: from.account.id, kind, amountVnd: amount, category, description: desc, date, source: 'chat' },
      impactPreview: [
        { label: 'Loại giao dịch', value: kind === 'income' ? 'Thu nhập (+)' : 'Chi tiêu (-)', tone: kind === 'income' ? 'positive' : 'warning' },
        { label: 'Số tiền', value: fmtVnd(amount), tone: 'info' },
        { label: 'Danh mục', value: category, tone: 'info' },
        { label: 'Tài khoản', value: from.account.name, tone: 'info' },
        { label: 'Ngày', value: dateVn, tone: 'info' },
      ],
    },
  };
}

/** Sửa hoặc hoàn tác (bút toán đảo, luật 8) một giao dịch đã ghi, chọn đúng theo event_id. */
export function proposeTransactionChange(
  a: { action?: unknown; event_id?: unknown; amount_vnd?: unknown; category?: unknown; description?: unknown; reason?: unknown },
  ctx: ProposalCtx,
): ProposalOutcome {
  const id = String(a.event_id ?? '').trim();
  const row = ledgerRows(ctx.facts).find((r) => r.id === id);
  if (!row) return { kind: 'error', error: `Không có giao dịch id "${id}". Gọi ledger_transactions để lấy id đúng.` };
  const mismatch = changeTargetMismatch(ctx.question, row);
  if (mismatch) return { kind: 'error', error: mismatch };
  const label = `${row.description || row.category} · ${fmtVnd(row.amount)} · ${fmtVnDate(row.date)}`;
  if (a.action === 'delete') {
    return {
      kind: 'proposal',
      proposal: {
        id: newId('v2-del'),
        name: 'delete_transaction',
        title: `Hoàn tác giao dịch: ${row.description || row.category}`,
        summary: `Tạo bút toán đảo cho ${label}; số dư ${row.accountName} được hoàn lại.`,
        requiresConfirmation: true,
        args: { eventId: row.id, reason: String(a.reason ?? '').trim() || 'Hoàn tác theo yêu cầu của bạn' },
        impactPreview: [
          { label: 'Giao dịch hoàn tác', value: label, tone: 'risk' },
          { label: 'Cơ chế ghi sổ', value: 'Bút toán đảo, không xóa lịch sử', tone: 'info' },
        ],
      },
    };
  }
  const newAmount = amountOf(a.amount_vnd);
  const newCategory = a.category === undefined || a.category === null || a.category === '' ? row.category : pickCategory(ctx.facts, a.category);
  if (!newCategory) return { kind: 'error', error: `Danh mục "${String(a.category)}" không có. Chọn một trong: ${workspaceCategories(ctx.facts).join(', ')}.` };
  if (!newAmount && newCategory === row.category && !a.description) return { kind: 'error', error: 'Không có gì thay đổi: cần amount_vnd, category hoặc description mới.' };
  const amount = newAmount ?? Number(row.amount);
  return {
    kind: 'proposal',
    proposal: {
      id: newId('v2-upd'),
      name: 'update_transaction',
      title: `Sửa giao dịch: ${row.description || row.category}`,
      summary: `${label} → ${fmtVnd(amount)} · ${newCategory} (có ghi lịch sử).`,
      requiresConfirmation: true,
      args: {
        eventId: row.id,
        category: newCategory,
        amountVnd: amount,
        description: String(a.description ?? '').trim() || row.description || newCategory,
        reason: String(a.reason ?? '').trim() || 'Sửa theo yêu cầu của bạn',
      },
      impactPreview: [
        { label: 'Giao dịch gốc', value: label, tone: 'info' },
        ...(newAmount && newAmount !== Number(row.amount) ? [{ label: 'Số tiền mới', value: fmtVnd(newAmount), tone: 'warning' as const }] : []),
        ...(newCategory !== row.category ? [{ label: 'Danh mục mới', value: newCategory, tone: 'positive' as const }] : []),
      ],
    },
  };
}

/** Ngân sách và mục tiêu: dùng lại bộ dựng thẻ đã kiểm của hệ thống, chỉ đưa vào tham số có cấu trúc. */
export function proposePlanChange(
  a: { action?: unknown; category?: unknown; amount_vnd?: unknown; month?: unknown; goal_name?: unknown; target_vnd?: unknown; months?: unknown },
  ctx: ProposalCtx,
): ProposalOutcome {
  const action = String(a.action ?? '');
  const map: Record<string, AiToolName> = {
    create_budget: 'create_budget',
    delete_budget: 'delete_budget',
    create_goal: 'create_plan_and_aim',
    update_goal: 'update_plan_or_goal',
  };
  const tool = map[action];
  if (!tool) return { kind: 'error', error: `action phải là một trong ${Object.keys(map).join(', ')}` };
  const month = String(a.month ?? '').trim() || vnTodayIso(ctx.clockIso).slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(month)) return { kind: 'error', error: 'month phải có dạng YYYY-MM' };
  let args: Record<string, unknown>;
  if (tool === 'create_budget') {
    const category = pickCategory(ctx.facts, a.category);
    if (!category) return { kind: 'error', error: `Danh mục "${String(a.category ?? '')}" không có. Chọn một trong: ${workspaceCategories(ctx.facts).join(', ')}.` };
    const amount = amountOf(a.amount_vnd);
    if (!amount) return { kind: 'need_input', missingFields: ['amountVnd'], prompt: `Bạn muốn đặt ngân sách ${category} bao nhiêu tiền?` };
    args = { category, amountVnd: amount, month };
  } else if (tool === 'delete_budget') {
    args = { month };
  } else if (tool === 'create_plan_and_aim') {
    const target = amountOf(a.target_vnd ?? a.amount_vnd);
    if (!target) return { kind: 'need_input', missingFields: ['amountVnd'], prompt: 'Mục tiêu này cần bao nhiêu tiền?' };
    const months = amountOf(a.months);
    const goalName = String(a.goal_name ?? '').trim() || 'Mục tiêu tiết kiệm';
    // Mục tiêu ≤ 12 tháng (quỹ Tết, du lịch…) là tiền để dành, không giả định lãi 6%/năm: góp = mục tiêu ÷ số tháng, khớp finance_calculator.
    // Bộ tính lộ trình có sẵn (PMT, khả thi theo dư tiền thật, bảng 3 sheet); chỉ đưa tham số có cấu trúc.
    const sim = computeGoalRoadmapAndWorkbook(goalName, ctx.facts, ctx.clockIso, { goalName, targetVnd: target, ...(months ? { horizonMonths: Math.min(months, 600) } : {}), ...(months && months <= 12 ? { annualRatePct: 0 } : {}) });
    return { kind: 'proposal', proposal: buildPlanAimToolProposal(ctx.facts, ctx.clockIso, sim), goalRoadmap: sim.roadmap };
  } else {
    const amount = amountOf(a.amount_vnd ?? a.target_vnd);
    if (!amount) return { kind: 'need_input', missingFields: ['amountVnd'], prompt: 'Bạn muốn đổi mục tiêu thành bao nhiêu tiền?' };
    args = { amountVnd: amount, ...(a.goal_name ? { name: String(a.goal_name) } : {}) };
  }
  // Bộ dựng cũ còn đọc câu hỏi gốc để đoán khi thiếu tham số; đưa tên mục tiêu thay cho câu hỏi để nó không đoán sai.
  const hint = tool === 'update_plan_or_goal' ? `cap nhat muc tieu ${String(a.goal_name ?? '')}` : String(a.goal_name ?? a.category ?? '');
  const built = buildProposalFromActionArgs(tool, args, hint, ctx.facts, ctx.clockIso);
  if (!built) return { kind: 'error', error: 'Không dựng được thẻ đề xuất.' };
  if (isNeedInput(built)) return { kind: 'need_input', missingFields: built.missingFields, prompt: built.prompt };
  return { kind: 'proposal', proposal: built };
}
