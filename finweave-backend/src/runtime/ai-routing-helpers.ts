import type { Tx } from './uow.ts';
import { safeSubquery } from './uow.ts';
import { computeProactiveBriefing, type BriefingProfileOptions, type ProactiveBriefingData } from './ai-briefing.ts';
import type { AiAgentResponse, ToolCallProposal } from './ai-function-calling.ts';
import { parseVietnameseMoneyVnd } from './ai-natural-parse.ts';

export interface PiiSummary {
  redactedCount: number;
  redactedTypes: string[];
}

export const foldViText = (s: string): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

export const fmtVnd = (amount: bigint | number): string =>
  `${new Intl.NumberFormat('vi-VN').format(typeof amount === 'bigint' ? amount : Math.round(amount))} ₫`;

export const fmtVnDate = (iso: string): string => {
  const m = String(iso ?? '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso ?? '');
};

export function vnTodayIso(clockIso: string): string {
  const ms = Date.parse(clockIso || '') || Date.now();
  return new Date(ms + 7 * 3600_000).toISOString().slice(0, 10);
}

export function formatIsoMonthsToVn(text: string): string {
  return String(text ?? '').replace(/\b(th[aá]ng)\s+(20\d{2})-(0?[1-9]|1[0-2])\b/giu, (_m, kw, y, mo) => `${kw} ${Number(mo)}/${y}`);
}

export function isThirdPartyTransferRequest(question: string): boolean {
  const f = foldViText(question);
  if (!f) return false;
  return (
    /\bchuyen\s+(?:tien\s+)?(?:giup|gium|ho)\b/.test(f) ||
    /\b(?:giup|gium|ho)\s+(?:minh|toi|em|anh|chi)\s+chuyen\b/.test(f) ||
    (/\bchuyen\b.*\bcho\s+(?:me|bo|ba|anh|chi|em|ban|vo|chong)\b/.test(f) && /\b(?:qua\s+(?:momo|zalo|ngan\s+hang|zalopay)|giup|gium)\b/.test(f))
  );
}

export function isInternalTransferOrAtmWithdrawal(question: string): boolean {
  const f = foldViText(question);
  if (!f || isThirdPartyTransferRequest(question)) return false;
  if (/\brut\b.*\b(?:tien\s*mat|atm|cay\s*atm)\b/.test(f) || /\brut\s+\d.*\b(?:atm|tien\s*mat|ngan\s*hang)\b/.test(f)) {
    return true;
  }
  if (/\b(?:chuyen\s*khoan|chuyen\s*tien|chuyen)\b.*\btu\b.*\b(?:sang|toi|den|vao)\b/.test(f)) {
    return true;
  }
  if (/\bnap\b.*\btu\b.*\b(?:vao|sang)\b/.test(f)) {
    return true;
  }
  return false;
}

export function asksAvailableCash(question: string): boolean {
  const f = foldViText(question);
  if (!f) return false;
  if (/\b(?:tieu\s*duoc|ngan\s*sach|du\s*bao|cuoi\s*thang|am\s*tien|chay\s*tui)\b/.test(f)) return false;
  return /\b(?:con\s+bao\s+nhieu\s+tien|dang\s+co\s+(?:tong\s+cong\s+)?bao\s+nhieu\s+tien|hien\s+co\s+bao\s+nhieu|tien\s+hien\s+co|tong\s+so\s+du|so\s+du\s+(?:hien\s+tai|con\s+lai|tung\s+tai\s+khoan)|con\s+lai\s+bao\s+nhieu\s+tien|tong\s+tien\s+hien\s+co|tong\s+cong\s+bao\s+nhieu\s+tien)\b/.test(
    f,
  );
}

export function asksSafeToSpend(question: string): boolean {
  const f = foldViText(question);
  if (!f) return false;
  return /\b(?:tieu\s+duoc\s+bao\s+nhieu|duoc\s+tieu\s+bao\s+nhieu|chi\s+duoc\s+bao\s+nhieu|hom\s+nay.{0,16}tieu\s+duoc|tieu\s+duoc\s+hom\s+nay|con\s+tieu\s+duoc|safe\s+to\s+spend|han\s+muc\s+hom\s+nay)\b/.test(
    f,
  );
}

export function asksEndOfMonthForecast(question: string): boolean {
  const f = foldViText(question);
  if (!f) return false;
  return /\b(?:co\s+bi\s+am\s+tien|bi\s+am\s+tien|am\s+tien\s+khong|du\s+(?:den|toi)\s+cuoi\s+thang|cuoi\s+thang.{0,20}(?:con|bi\s+am|het\s+tien))\b/.test(
    f,
  );
}

export function asksAffordabilityCheck(question: string): boolean {
  const f = foldViText(question);
  if (!f) return false;
  return (
    /\b(?:co\s+)?du\s+tien\b.*\b(?:khong|ko)\b/.test(f) ||
    /\bco\s+du\s+tien\s+(?:de\s+)?(?:dong|tra|mua|chi|thanh\s*toan)\b/.test(f)
  );
}

export function hasClearFinancialSignal(question: string): boolean {
  const f = foldViText(question);
  if (!f) return false;
  if (parseVietnameseMoneyVnd(question) !== null) return true;
  return /\b(?:tien|chi|thu|tieu|mua|ban|luong|thuong|ngan\s*sach|han\s*muc|muc\s*tieu|ke\s*hoach|so\s*du|tai\s*khoan|giao\s*dich|hoa\s*don|chuyen|rut|vay|no|tiet\s*kiem|dau\s*tu|vang|co\s*phieu|bieu\s*do|phan\s*tich|so\s*sanh|du\s*bao|thue|tra\s*gop|lai\s*suat|ca\s*phe|cafe|an\s*uong|xang|grab|momo)\b/.test(
    f,
  );
}

export async function loadBriefingWithProfile(
  tx: Tx | null | undefined,
  workspaceId: string,
  factsPayload: any,
  clockIso: string,
): Promise<ProactiveBriefingData> {
  let profileOpts: BriefingProfileOptions | undefined;
  if (tx && workspaceId) {
    profileOpts = await safeSubquery(
      tx,
      'routing_briefing_profile',
      async () => {
        const pr = await tx.one(
          `SELECT payday_of_month, default_statement_day, emergency_months_target
           FROM fw_commerce.user_finance_profile WHERE workspace_id = $1`,
          [workspaceId],
        );
        if (!pr) return undefined;
        return {
          paydayOfMonth: pr.payday_of_month ? Number(pr.payday_of_month) : null,
          defaultStatementDay: pr.default_statement_day ? Number(pr.default_statement_day) : null,
          emergencyMonthsTarget: pr.emergency_months_target ? Number(pr.emergency_months_target) : 3,
        };
      },
      undefined,
    );
  }
  return computeProactiveBriefing(factsPayload ?? {}, clockIso, profileOpts ?? factsPayload?.__profile);
}

function computeAccountBalances(factsPayload: any, asOfDate: string): Array<{ id: string; name: string; kind: string; balanceVnd: number }> {
  const rawAccounts: any[] = Array.isArray(factsPayload?.accounts) ? factsPayload.accounts : [];
  const active = rawAccounts.filter((a) => !(a?.payload?.archived ?? a?.archived));
  const balances = new Map<string, number>();
  for (const a of active) {
    const p = a?.payload ?? a;
    const ob = Number(p?.openingBalance?.value ?? p?.opening?.value ?? p?.opening ?? 0);
    balances.set(String(a.id), Number.isFinite(ob) ? Math.round(ob) : 0);
  }
  const rawEvents: any[] = Array.isArray(factsPayload?.events) ? factsPayload.events : [];
  for (const raw of rawEvents) {
    const p = raw?.payload ?? raw;
    const posting = p?.posting ?? 'posted';
    const isRev = Boolean(p?.reversalOf || raw?.reversal);
    const desc = String(p?.description ?? '');
    const d = String(p?.date ?? '').slice(0, 10);
    if (posting !== 'posted' || isRev || p?.kind === 'opening' || /^\[ĐÃ (?:XÓA|HỦY)\]/i.test(desc)) continue;
    if (asOfDate && d > asOfDate) continue;
    const amt = Math.round(Number(p?.amount?.value ?? p?.amount ?? 0)) || 0;
    const src = String(p?.accountId ?? p?.account ?? '');
    const dst = String(p?.toAccountId ?? p?.to ?? '');
    if (p?.kind === 'income' || p?.kind === 'refund') {
      if (balances.has(src)) balances.set(src, balances.get(src)! + amt);
    } else if (p?.kind === 'adjustment') {
      const signed = Math.round(Number(p?.signed?.value ?? p?.signed ?? amt)) || 0;
      if (balances.has(src)) balances.set(src, balances.get(src)! + signed);
    } else if (p?.kind === 'expense' || p?.kind === 'investment') {
      if (balances.has(src)) balances.set(src, balances.get(src)! - amt);
    } else if (p?.kind === 'transfer') {
      if (balances.has(src)) balances.set(src, balances.get(src)! - amt);
      if (balances.has(dst)) balances.set(dst, balances.get(dst)! + amt);
    }
  }
  return active.map((a) => {
    const p = a?.payload ?? a;
    return {
      id: String(a.id),
      name: String(p?.name ?? a.id),
      kind: String(p?.kind ?? 'bank'),
      balanceVnd: balances.get(String(a.id)) ?? 0,
    };
  });
}

export function tryBuildThirdPartyTransferRefusal(
  turnId: string,
  pii: PiiSummary = { redactedCount: 0, redactedTypes: [] },
): AiAgentResponse {
  const msg =
    'FinWeave không hỗ trợ chuyển tiền hộ hay thực hiện thanh toán thay bạn để bảo vệ an toàn tài khoản. ' +
    'Bạn hãy tự chuyển khoản trên ứng dụng ngân hàng hoặc ví điện tử, rồi nhắn lại cho mình nếu muốn ghi giao dịch vào sổ nhé.';
  return {
    mode: 'qa_general',
    turnId,
    conclusion: 'FinWeave không hỗ trợ chuyển tiền hộ.',
    narrative: msg,
    model: 'finweave-transfer-policy-v1',
    piiRedaction: pii,
    outputVerified: true,
    toolsUsed: ['transfer_policy_guard'],
    toolCalls: [],
    suggestedFollowUps: ['Ghi khoản chi chuyển tiền sau khi đã chuyển', 'Xem Tiền hiện có của các tài khoản'],
  };
}

export function tryBuildInternalTransferResponse(params: {
  question: string;
  factsPayload: any;
  clockIso: string;
  isReadOnly?: boolean;
  overrideAmountVnd?: number | null;
  turnId: string;
  pii?: PiiSummary;
}): AiAgentResponse | null {
  if (!isInternalTransferOrAtmWithdrawal(params.question)) return null;
  const pii = params.pii ?? { redactedCount: 0, redactedTypes: [] };
  if (params.isReadOnly) {
    return {
      mode: 'react_agent',
      turnId: params.turnId,
      conclusion: 'Mức quyền Trợ lý đang là Chỉ đọc.',
      narrative: 'Chế độ Chỉ đọc không tạo thẻ chuyển nội bộ. Hãy bật mức Cùng làm để xem trước và xác nhận.',
      model: 'finweave-transfer-v1',
      piiRedaction: pii,
      outputVerified: true,
      toolsUsed: ['internal_transfer_parser'],
      toolCalls: [],
      suggestedFollowUps: [],
    };
  }

  const parsedAmt = parseVietnameseMoneyVnd(params.question);
  const amountVnd = parsedAmt !== null ? Number(parsedAmt) : params.overrideAmountVnd && params.overrideAmountVnd > 0 ? Math.round(params.overrideAmountVnd) : null;
  if (!amountVnd || amountVnd <= 0) {
    return {
      mode: 'qa_general',
      turnId: params.turnId,
      conclusion: 'Cần bổ sung số tiền chuyển nội bộ.',
      narrative: 'Bạn muốn chuyển hoặc rút số tiền bao nhiêu đồng?',
      model: 'finweave-transfer-v1',
      piiRedaction: pii,
      outputVerified: true,
      needInput: { code: 'NEED_INPUT', missingFields: ['amountVnd'], prompt: 'Bạn muốn chuyển hoặc rút số tiền bao nhiêu đồng?' },
      toolsUsed: ['internal_transfer_parser'],
      toolCalls: [],
      suggestedFollowUps: [],
    };
  }

  const active = ((params.factsPayload?.accounts ?? []) as any[]).filter((a) => !(a?.payload?.archived ?? a?.archived));
  const f = foldViText(params.question);
  const isAtm = /\brut\b.*\b(?:tien\s*mat|atm|cay\s*atm)\b/.test(f);

  const findAccount = (hint: string) => {
    const h = foldViText(hint);
    if (!h) return null;
    return (
      active.find((a) => {
        const nm = foldViText(String(a?.payload?.name ?? a?.name ?? ''));
        return nm && (nm === h || nm.includes(h) || h.includes(nm));
      }) ??
      active.find((a) => {
        const kd = foldViText(String(a?.payload?.kind ?? a?.kind ?? ''));
        if (/\btien\s*mat\b/.test(h)) return kd === 'cash';
        if (/\bngan\s*hang\b|\btechcombank\b|\btpbank\b|\bvcb\b|\bvietcombank\b|\bbidv\b|\bacb\b/.test(h)) return kd === 'bank';
        if (/\bvi\b|\bmomo\b|\bzalo/.test(h)) return kd === 'wallet' || kd === 'ewallet';
        return false;
      }) ??
      null
    );
  };

  let fromAcc: any = null;
  let toAcc: any = null;
  if (isAtm) {
    fromAcc =
      active.find((a) => foldViText(String(a?.payload?.name ?? a?.name ?? '')).split(/\s+/).some((w) => w.length >= 3 && f.includes(w))) ??
      active.find((a) => String(a?.payload?.kind ?? a?.kind) === 'bank') ??
      active[0] ??
      null;
    toAcc =
      active.find((a) => String(a?.payload?.kind ?? a?.kind) === 'cash' && a.id !== fromAcc?.id) ??
      active.find((a) => foldViText(String(a?.payload?.name ?? a?.name ?? '')).includes('tien mat') && a.id !== fromAcc?.id) ??
      null;
  } else {
    const pair = params.question.match(/\bt[uừ]\s+(.+?)\s+(?:sang|tới|đến|vào)\s+(.+?)(?=$|[,.?!]|\s+(?:ngày|hôm|với|số tiền))/i);
    fromAcc = (pair ? findAccount(pair[1]!) : null) ?? active[0] ?? null;
    toAcc = (pair ? findAccount(pair[2]!) : null) ?? active.find((a) => a.id !== fromAcc?.id) ?? null;
  }

  if (!fromAcc || !toAcc || fromAcc.id === toAcc.id) {
    return {
      mode: 'qa_general',
      turnId: params.turnId,
      conclusion: 'Rút tiền mặt ATM là chuyển nội bộ giữa ngân hàng và tiền mặt, tổng Tiền hiện có không đổi.',
      narrative: `Rút ${fmtVnd(amountVnd)} tiền mặt ở ATM là chuyển nội bộ (không phải khoản chi). Sổ hiện chưa có đủ hai tài khoản nguồn và đích (Tiền mặt) để lập thẻ chuyển 2 chân.`,
      model: 'finweave-transfer-v1',
      piiRedaction: pii,
      outputVerified: true,
      toolsUsed: ['internal_transfer_parser'],
      toolCalls: [],
      suggestedFollowUps: [],
    };
  }

  const fromName = String(fromAcc?.payload?.name ?? fromAcc?.name ?? 'Tài khoản nguồn');
  const toName = String(toAcc?.payload?.name ?? toAcc?.name ?? 'Tài khoản đích');
  const todayIso = vnTodayIso(params.clockIso);
  const dateVn = fmtVnDate(todayIso);
  const desc = isAtm ? `Rút tiền mặt ATM (${fromName} → ${toName})` : `Chuyển nội bộ từ ${fromName} sang ${toName}`;

  const proposal: ToolCallProposal = {
    id: `xfer-${Date.now()}`,
    name: 'add_transaction',
    title: `Chuyển nội bộ: ${fmtVnd(amountVnd)} (${fromName} → ${toName})`,
    summary: `${desc} · ${fmtVnd(amountVnd)} · ngày ${dateVn}.`,
    requiresConfirmation: true,
    args: {
      accountId: fromAcc.id,
      toAccountId: toAcc.id,
      kind: 'transfer',
      amountVnd,
      category: 'Chuyển tiền',
      description: desc,
      date: todayIso,
    },
    impactPreview: [
      { label: 'Loại giao dịch', value: 'Chuyển nội bộ (2 chân)', tone: 'info' },
      { label: 'Tài khoản nguồn (-)', value: fromName, tone: 'warning' },
      { label: 'Tài khoản đích (+)', value: toName, tone: 'positive' },
      { label: 'Số tiền', value: fmtVnd(amountVnd), tone: 'info' },
      { label: 'Tổng Tiền hiện có', value: 'Không đổi', tone: 'info' },
      { label: 'Ngày', value: dateVn, tone: 'info' },
    ],
  };

  return {
    mode: 'tool_proposal',
    turnId: params.turnId,
    conclusion: proposal.title,
    narrative: `Đã chuẩn bị thẻ chuyển nội bộ ${fmtVnd(amountVnd)} từ ${fromName} sang ${toName} (tổng Tiền hiện có không đổi). Kiểm tra và bấm Xác nhận để ghi vào sổ nhé.`,
    model: 'finweave-transfer-v1',
    piiRedaction: pii,
    outputVerified: true,
    toolsUsed: ['internal_transfer_parser'],
    toolCalls: [proposal],
    suggestedFollowUps: [],
  };
}

export async function buildAvailableCashResponse(params: {
  tx?: Tx | null;
  workspaceId: string;
  factsPayload: any;
  clockIso: string;
  turnId: string;
  pii?: PiiSummary;
}): Promise<AiAgentResponse> {
  const briefing = await loadBriefingWithProfile(params.tx, params.workspaceId, params.factsPayload, params.clockIso);
  const accounts = computeAccountBalances(params.factsPayload, briefing.asOfDate);
  const activeText = accounts.map((a) => `${a.name}: ${fmtVnd(a.balanceVnd)}`).join(', ');
  const conclusion = `Tiền hiện có của bạn là ${fmtVnd(briefing.availableCashVnd)}${activeText ? ` (${activeText})` : ''}.`;
  return {
    mode: 'text_to_sql',
    turnId: params.turnId,
    conclusion,
    narrative: `Tổng Tiền hiện có trên các tài khoản thanh khoản là ${fmtVnd(briefing.availableCashVnd)}${activeText ? `, gồm ${activeText}` : ''}.`,
    model: 'finweave-briefing-deterministic-v1',
    piiRedaction: params.pii ?? { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: ['compute_available_cash'],
    toolCalls: [],
    suggestedFollowUps: ['Hôm nay mình tiêu được bao nhiêu?', 'Tháng này mình có bị âm tiền không?'],
  };
}

export async function buildSafeToSpendResponse(params: {
  tx?: Tx | null;
  workspaceId: string;
  factsPayload: any;
  clockIso: string;
  turnId: string;
  pii?: PiiSummary;
}): Promise<AiAgentResponse> {
  const briefing = await loadBriefingWithProfile(params.tx, params.workspaceId, params.factsPayload, params.clockIso);
  const todayText = fmtVnd(briefing.safeToSpendTodayVnd);
  const periodText = fmtVnd(briefing.safeToSpendVnd);
  const minus = ([['đã để dành cho mục tiêu', briefing.earmarkedVnd], ['khoản phải trả trong Kế hoạch', briefing.obligationsDueVnd], ['phần cần góp cho mục tiêu', briefing.goalUnfundedVnd]] as const).filter(([, amount]) => amount > 0);
  const steps = `Tiền hiện có ${fmtVnd(briefing.availableCashVnd)}${minus.length ? minus.map(([label, amount]) => `, trừ ${fmtVnd(amount)} ${label}`).join('') : ', chưa có khoản nào phải trừ'}`;
  return {
    mode: 'text_to_sql',
    turnId: params.turnId,
    conclusion: `Tiêu được hôm nay: ${todayText}.`,
    narrative: `Hôm nay mức Tiêu được là ${todayText}. Tiêu được còn lại trong kỳ là ${periodText}: ${steps}.`,
    model: 'finweave-briefing-deterministic-v1',
    piiRedaction: params.pii ?? { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: ['compute_safe_to_spend'],
    toolCalls: [],
    suggestedFollowUps: ['Mình còn bao nhiêu tiền?', 'Tháng này mình có bị âm tiền không?'],
  };
}

export async function buildEndOfMonthForecastResponse(params: {
  tx?: Tx | null;
  workspaceId: string;
  factsPayload: any;
  clockIso: string;
  turnId: string;
  pii?: PiiSummary;
}): Promise<AiAgentResponse> {
  const briefing = await loadBriefingWithProfile(params.tx, params.workspaceId, params.factsPayload, params.clockIso);
  const asOf = briefing.asOfDate;
  const [y, m, d] = asOf.split('-').map(Number);
  const monthDays = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
  const daysLeft = Math.max(0, monthDays - d!);
  const curYm = asOf.slice(0, 7);
  const billsThisMonth = briefing.upcomingBills30d
    .filter((b) => b.dueDate.startsWith(curYm) && b.dueDate > asOf)
    .reduce((s, b) => s + b.expectedAmountVnd, 0);
  const projectedDailySpend = Math.round(briefing.weightedDailyBurnVnd * daysLeft);
  const projectedEndCash = Math.round(briefing.availableCashVnd - billsThisMonth - projectedDailySpend);
  const willBeNegative = projectedEndCash < 0;
  const monthLabel = `tháng ${m}/${y}`;
  const conclusion = willBeNegative
    ? `Dự kiến cuối ${monthLabel} có nguy cơ âm khoảng ${fmtVnd(Math.abs(projectedEndCash))}.`
    : `Dự kiến cuối ${monthLabel} không bị âm tiền, ước còn khoảng ${fmtVnd(projectedEndCash)}.`;
  const narrative =
    `${conclusion} Hiện Tiền hiện có là ${fmtVnd(briefing.availableCashVnd)}; trong ${daysLeft} ngày còn lại tới cuối tháng dự kiến có ${fmtVnd(billsThisMonth)} hóa đơn sắp tới và khoảng ${fmtVnd(projectedDailySpend)} chi sinh hoạt theo nhịp hiện tại.`;

  return {
    mode: 'forecast_radar',
    turnId: params.turnId,
    conclusion,
    narrative,
    model: 'finweave-forecast-deterministic-v1',
    piiRedaction: params.pii ?? { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: ['compute_eom_forecast'],
    toolCalls: [],
    suggestedFollowUps: ['Hôm nay mình tiêu được bao nhiêu?', 'Có khoản định kỳ nào sắp phải trả không?'],
  };
}

export async function tryBuildAffordabilityCheckResponse(params: {
  tx?: Tx | null;
  workspaceId: string;
  question: string;
  factsPayload: any;
  clockIso: string;
  turnId: string;
  pii?: PiiSummary;
}): Promise<AiAgentResponse | null> {
  if (!asksAffordabilityCheck(params.question)) return null;
  const amtBig = parseVietnameseMoneyVnd(params.question);
  if (!amtBig || amtBig <= 0n) return null;
  const amt = Number(amtBig);
  const briefing = await loadBriefingWithProfile(params.tx, params.workspaceId, params.factsPayload, params.clockIso);
  const pii = params.pii ?? { redactedCount: 0, redactedTypes: [] };

  let conclusion: string;
  let detail: string;
  if (amt <= briefing.safeToSpendVnd) {
    conclusion = `Có, bạn đủ tiền cho khoản ${fmtVnd(amt)} (nằm trong mức Tiêu được, không bị thiếu cho các hóa đơn và mục tiêu sắp tới).`;
    detail = `Bạn đủ khả năng chi ${fmtVnd(amt)} mà không bị thiếu hụt: Tiêu được hiện là ${fmtVnd(briefing.safeToSpendVnd)} và Tiền hiện có là ${fmtVnd(briefing.availableCashVnd)}, sau khi chi vẫn còn an toàn cho hóa đơn và mục tiêu.`;
  } else if (amt <= briefing.availableCashVnd) {
    const shortSafe = fmtVnd(amt - Math.max(0, briefing.safeToSpendVnd));
    conclusion = `Tiền hiện có đủ ${fmtVnd(amt)}, nhưng vượt mức Tiêu được ${shortSafe}.`;
    detail = `Tiền hiện có của bạn là ${fmtVnd(briefing.availableCashVnd)} (đủ để chi ${fmtVnd(amt)}), tuy nhiên mức Tiêu được chỉ còn ${fmtVnd(briefing.safeToSpendVnd)} vì cần giữ phần cho hóa đơn sắp tới và mục tiêu.`;
  } else {
    const missing = fmtVnd(amt - briefing.availableCashVnd);
    conclusion = `Chưa đủ tiền cho khoản ${fmtVnd(amt)} (còn thiếu ${missing}).`;
    detail = `Khoản ${fmtVnd(amt)} vượt cả Tiền hiện có (${fmtVnd(briefing.availableCashVnd)}) lẫn mức Tiêu được (${fmtVnd(briefing.safeToSpendVnd)}), hiện thiếu ${missing}.`;
  }

  return {
    mode: 'qa_general',
    turnId: params.turnId,
    conclusion,
    narrative: detail,
    model: 'finweave-affordability-v1',
    piiRedaction: pii,
    outputVerified: true,
    toolsUsed: ['compute_affordability'],
    toolCalls: [],
    suggestedFollowUps: ['Hôm nay mình tiêu được bao nhiêu?', 'Tháng này mình có bị âm tiền không?'],
  };
}

export async function tryBuildDirectFinancialResponse(params: {
  tx?: Tx | null;
  workspaceId: string;
  question: string;
  factsPayload: any;
  clockIso: string;
  isReadOnly?: boolean;
  turnId: string;
  pii?: PiiSummary;
}): Promise<AiAgentResponse | null> {
  if (isThirdPartyTransferRequest(params.question)) return tryBuildThirdPartyTransferRefusal(params.turnId, params.pii);
  const transfer = tryBuildInternalTransferResponse(params);
  if (transfer) return transfer;
  if (asksAvailableCash(params.question)) return buildAvailableCashResponse(params);
  if (asksSafeToSpend(params.question)) return buildSafeToSpendResponse(params);
  if (asksEndOfMonthForecast(params.question)) return buildEndOfMonthForecastResponse(params);
  const afford = await tryBuildAffordabilityCheckResponse(params);
  if (afford) return afford;
  return null;
}

export async function tryHandleS1DeterministicFallback(params: {
  tx?: Tx | null;
  workspaceId: string;
  question: string;
  factsPayload: any;
  clockIso: string;
  isReadOnly?: boolean;
  turnId: string;
  pii?: PiiSummary;
}): Promise<AiAgentResponse | null> {
  const direct = await tryBuildDirectFinancialResponse(params);
  if (direct) return direct;

  const f = foldViText(params.question);
  const pii = params.pii ?? { redactedCount: 0, redactedTypes: [] };

  // So sánh gửi tiết kiệm vs mua vàng (câu #30)
  if (/\b(?:gui\s+tiet\s+kiem.*mua\s+vang|mua\s+vang.*gui\s+tiet\s+kiem)\b/.test(f)) {
    const briefing = await loadBriefingWithProfile(params.tx, params.workspaceId, params.factsPayload, params.clockIso);
    const narrative =
      `Tùy mục tiêu thời gian và mức chịu biến động của bạn (Tiền hiện có ${fmtVnd(briefing.availableCashVnd)}):\n` +
      '• Gửi tiết kiệm: lãi suất ổn định, rút linh hoạt hoặc đúng kỳ hạn, phù hợp quỹ dự phòng 3–6 tháng và mục tiêu ngắn hạn dưới 1 năm.\n' +
      '• Mua vàng: giữ sức mua dài hạn trước lạm phát, nhưng chênh lệch mua–bán lớn và giá biến động mạnh nếu cần tiền gấp.\n' +
      'Thông tin tham khảo, không phải tư vấn đầu tư.';
    return {
      mode: 'qa_general',
      turnId: params.turnId,
      conclusion: 'Gửi tiết kiệm phù hợp an toàn ngắn hạn; vàng phù hợp giữ giá dài hạn.',
      narrative,
      model: 'finweave-advisor-deterministic-v1',
      piiRedaction: pii,
      outputVerified: true,
      toolsUsed: ['advisor_compare_options'],
      toolCalls: [],
      suggestedFollowUps: ['Quỹ dự phòng của mình nên bao nhiêu?'],
    };
  }

  // Đánh giá có tiêu hoang / chi nhiều không (#47, "tuần này mình ăn uống có nhiều không")
  if (/\b(?:tieu\s+hoang|chi\s+hoang|chi\s+tieu\s+co\s+nhieu|an\s+uong\s+co\s+nhieu|tieu\s+co\s+nhieu)\b/.test(f)) {
    const briefing = await loadBriefingWithProfile(params.tx, params.workspaceId, params.factsPayload, params.clockIso);
    const curYm = briefing.asOfDate.slice(0, 7);
    const monthNum = Number(curYm.slice(5, 7));
    const yearNum = Number(curYm.slice(0, 4));
    let monthExp = 0;
    let monthInc = 0;
    const byCat = new Map<string, number>();
    for (const raw of (params.factsPayload?.events ?? []) as any[]) {
      const p = raw?.payload ?? raw;
      if (!p || p.posting !== 'posted' || p.reversalOf || raw?.reversal) continue;
      if (!String(p.date ?? '').startsWith(curYm)) continue;
      const amt = Math.round(Number(p.amount?.value ?? p.amount ?? 0)) || 0;
      if (p.kind === 'expense') {
        monthExp += amt;
        const cat = String(p.category ?? 'Khác');
        byCat.set(cat, (byCat.get(cat) ?? 0) + amt);
      } else if (p.kind === 'income') {
        monthInc += amt;
      }
    }
    const topCat = [...byCat.entries()].sort((a, b) => b[1] - a[1])[0];
    const wantsPct = monthExp > 0 ? Math.round((briefing.needTierBreakdown.wants / monthExp) * 100) : 0;
    const ratioNote = monthInc > 0 ? `chiếm ${Math.round((monthExp / monthInc) * 100)}% thu nhập tháng (${fmtVnd(monthInc)})` : 'trên thu nhập đã ghi nhận';
    const conclusion =
      monthInc > 0 && monthExp > monthInc * 0.8
        ? `Chi tiêu tháng ${monthNum}/${yearNum} đang ở mức cao (${fmtVnd(monthExp)}, ${ratioNote}).`
        : `Chi tiêu tháng ${monthNum}/${yearNum} ở mức ${fmtVnd(monthExp)} (${ratioNote}), hiện chưa có dấu hiệu vượt ngưỡng thu nhập.`;
    const narrative =
      `${conclusion}${topCat ? ` Nhóm chi lớn nhất là ${topCat[0]} (${fmtVnd(topCat[1])}).` : ''} ` +
      `Chi cho mong muốn linh hoạt hiện khoảng ${wantsPct}% tổng chi; mức Tiêu được còn lại là ${fmtVnd(briefing.safeToSpendVnd)}.`;
    return {
      mode: 'qa_general',
      turnId: params.turnId,
      conclusion,
      narrative,
      model: 'finweave-spending-review-v1',
      piiRedaction: pii,
      outputVerified: true,
      toolsUsed: ['spending_review_summary'],
      toolCalls: [],
      suggestedFollowUps: ['Vẽ biểu đồ chi tiêu theo danh mục tháng này'],
    };
  }

  // Phân tích chi tiêu 3 tháng gần đây (#63)
  if (/\bphan\s+tich\s+chi\s+tieu\b/.test(f)) {
    const today = vnTodayIso(params.clockIso);
    const [y, m] = today.split('-').map(Number);
    const months: Array<{ ym: string; label: string; total: number; topCat: string }> = [];
    for (let k = 2; k >= 0; k--) {
      const dt = new Date(Date.UTC(y!, m! - 1 - k, 1));
      const ym = dt.toISOString().slice(0, 7);
      const label = `tháng ${dt.getUTCMonth() + 1}/${dt.getUTCFullYear()}`;
      let total = 0;
      const cats = new Map<string, number>();
      for (const raw of (params.factsPayload?.events ?? []) as any[]) {
        const p = raw?.payload ?? raw;
        if (!p || p.posting !== 'posted' || p.reversalOf || raw?.reversal || p.kind !== 'expense') continue;
        if (!String(p.date ?? '').startsWith(ym)) continue;
        const amt = Math.round(Number(p.amount?.value ?? p.amount ?? 0)) || 0;
        total += amt;
        const cat = String(p.category ?? 'Khác');
        cats.set(cat, (cats.get(cat) ?? 0) + amt);
      }
      const top = [...cats.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Chưa có';
      months.push({ ym, label, total, topCat: top });
    }
    const lines = months.map((mo) => `• ${mo.label}: ${fmtVnd(mo.total)} (nhiều nhất: ${mo.topCat})`);
    return {
      mode: 'qa_general',
      turnId: params.turnId,
      conclusion: `Tổng hợp chi tiêu 3 tháng gần đây (${months[0]!.label} – ${months[2]!.label}).`,
      narrative: `Chi tiêu 3 tháng gần đây của bạn:\n${lines.join('\n')}`,
      model: 'finweave-spending-review-v1',
      piiRedaction: pii,
      outputVerified: true,
      toolsUsed: ['multi_month_expense_summary'],
      toolCalls: [],
      suggestedFollowUps: ['Vẽ biểu đồ chi tiêu theo danh mục tháng này'],
    };
  }

  // So sánh sản phẩm / dịch vụ ngoài sổ cái (#60)
  if (
    /\bso\s+sanh\b/.test(f) &&
    !/\b(?:chi\s*tieu|thu\s*nhap|an\s*uong|ca\s*phe|ngan\s*sach|thang\s*nay|thang\s*truoc|tuan\s*nay|tuan\s*truoc|danh\s*muc|tai\s*khoan|dong\s*tien)\b/.test(
      f,
    )
  ) {
    return {
      mode: 'qa_general',
      turnId: params.turnId,
      conclusion: 'FinWeave chưa hỗ trợ so sánh chi tiết hai sản phẩm khi chưa có kết nối tra cứu trực tiếp.',
      narrative:
        'Hiện mình chưa có dữ liệu thông số trực tiếp để so sánh hai sản phẩm này. Bạn có thể cho biết mức giá dự kiến (VD: "Mua tai nghe 4 triệu có ổn không?") để mình kiểm tra theo Tiêu được trong sổ nhé.',
      model: 'finweave-product-compare-fallback-v1',
      piiRedaction: pii,
      outputVerified: true,
      toolsUsed: [],
      toolCalls: [],
      suggestedFollowUps: ['Mua tai nghe 4 triệu bây giờ có ổn không?'],
    };
  }

  return null;
}
