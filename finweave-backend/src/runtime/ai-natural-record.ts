import type { Tx } from './uow.ts';
import type { AiAgentResponse, NeedInputResult, ToolCallProposal } from './ai-function-calling.ts';
import { loadLearnedMerchantAliases } from './hygiene-service.ts';
import { safeSubquery } from './uow.ts';
import { vnTodayIso } from './vn-date.ts';
import { accountAvailableBalances, ledgerFromFacts } from '../../../packages/domain/src/ledger-safe-to-spend.ts';
import { buildSourceProvenance, detectDuplicateAndAnomaly } from './ai-record-checks.ts';
import { isUnclearOrGibberishInput } from './ai-smalltalk.ts';
import { fmtVnDate, isInternalTransferOrAtmWithdrawal, isThirdPartyTransferRequest } from './ai-routing-helpers.ts';
import {
  extractSelfCorrectedText,
  isPriorTransactionCorrectionRequest,
  parseVietnameseMoneyVnd,
  parseVietnameseRelativeDate,
  splitNaturalRecordClauses,
  type SelfCorrectionResult,
} from './ai-natural-parse.ts';
export {
  extractSelfCorrectedText,
  isPriorTransactionCorrectionRequest,
  parseVietnameseMoneyVnd,
  parseVietnameseRelativeDate,
  splitNaturalRecordClauses,
  type SelfCorrectionResult,
};

const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

const fmtVnd = (amount: bigint | number): string =>
  `${new Intl.NumberFormat('vi-VN').format(typeof amount === 'bigint' ? amount : Math.round(amount))} ₫`;

const QUESTION_BLOCK_RE =
  /(?:bao nhieu|bao nhiu|bnhiu|\b(?:nhiu|may tien|het may|ton may|co on khong|co nen|nen mua|tu van|lap ke hoach|ke hoach|ngan sach|muc tieu|de danh|tich luy|bieu do|phan tich|thong ke|tong ket|tom tat|bao cao|co cau|phan bo|so sanh|so voi|tang hay giam|giam hay tang|lon nhat|cao nhat|nhieu nhat|du bao|chay tui|so du|hien co|tieu duoc hom nay|kha nang chi tra|tai sao|the nao|giai thich|chi bao nhieu|vi uy quyen|sap den han|han muc|mua noi|dang mua|san pham|sua buoc|tim giup|tieu hoang|chi hoang|gui tiet kiem|du tien|co loi khong|co lo khong|am tien|bi am|tra gop|co nhieu khong)\b|\?\s*$)/u;

// Chữ "nhiêu" (không có dấu huyền — khác "nhiều" trong "mua nhiều đồ 200k") luôn là từ để hỏi ("tiêu nhiêu tiền").
const ACCENTED_HOW_MUCH_RE = /\b(?:nhiêu|mấy\s*tiền|hết\s*mấy|tốn\s*mấy)\b/iu;

// Câu không dấu kiểu "thang nay toi tieu nhieu tien roi" (chưa có số tiền cụ thể) cũng là câu hỏi chi tiêu.
const UNACCENTED_SPEND_QUESTION_RE =
  /\b(?:tieu|chi|xai|ton|het)\s+(?:het\s+)?(?:bao\s*)?(?:nhieu|nhiu|bnhiu|bn|may)\b/u;

const OUT_OF_SCOPE_CREATIVE_RE =
  /\b(?:viet|lam|sang tac|ke|hat|ve|dich)\b.{0,24}\b(?:bai tho|tho|truyen|bai hat|nhac|tieu thuyet|lap trinh|kich ban)\b/i;

const RECORD_SIGNAL_RE =
  /\b(?:ghi|them|nhap|tao giao dich|an |uong|ca phe|cafe|coffee|pho|com|bun|mi|hu tieu|banh|tra sua|tra da|tra chanh|nhau|mua|do xang|grab|gojek|be\b|taxi|xe om|bat xe|gui xe|shopee|lazada|tiki|dong tien|tra tien|thanh toan|tien dien|tien nuoc|internet|wifi|tien nha|tien tro|tien phong|thue nha|thue tro|kham |nha khoa|benh vien|thuoc|vitamin|xem phim|hoc phi|nhan luong|luong|thuong|ban |thu nhap|khoan thu|chi |tieu |me cho|bo cho|ba cho|duoc cho|duoc tang|sang nay|trua nay|chieu nay|toi nay|hom qua|hom kia|di cho|co phieu|di thi|bang lai)\b/u;

export function looksLikeNaturalRecordRequest(raw: string): boolean {
  if (isPriorTransactionCorrectionRequest(raw) || isInternalTransferOrAtmWithdrawal(raw) || isThirdPartyTransferRequest(raw)) {
    return false;
  }
  const { effectiveText } = extractSelfCorrectedText(raw);
  const f = fold(effectiveText);
  if (
    !f ||
    QUESTION_BLOCK_RE.test(f) ||
    ACCENTED_HOW_MUCH_RE.test(effectiveText) ||
    OUT_OF_SCOPE_CREATIVE_RE.test(f) ||
    isUnclearOrGibberishInput(effectiveText)
  ) {
    return false;
  }
  if (/\b(?:co|nen|du|on|loi|hoang|nhieu|it|tot|xau|duoc)\b.*\b(?:khong|ko|chua)\s*$/u.test(f)) return false;
  if (/\bnen\b.+\bhay\b/u.test(f)) return false;
  if (UNACCENTED_SPEND_QUESTION_RE.test(f) && parseVietnameseMoneyVnd(effectiveText) === null) {
    return false;
  }
  // Tránh nhận nhầm từ đồng âm khi bỏ dấu: "mùa" (≠ mua), "bạn/bàn/bản" (≠ bán), "chỉ/chị" (≠ chi), "an toàn" (≠ ăn), "mục tiêu/chỉ tiêu".
  const safeLower = effectiveText
    .toLowerCase()
    .replace(/\b(?:mùa|bạn|bàn|bản|chỉ|chị|an\s+toàn|mục\s+tiêu|chỉ\s+tiêu)\b/gu, ' ');
  const fSafe = fold(safeLower);
  if (
    /^(?:xoa|huy|bo|hoan\s*tac|dao\s*but\s*toan|sua|doi|cap\s*nhat|chinh\s*sua|delete|remove|undo|revert)\b|\b(?:xoa|huy|hoan\s*tac)\s+(?:giao\s*dich|khoan|but\s*toan)\b/.test(
      f,
    )
  ) {
    return false;
  }
  if (/\bchuyen\b.*\btu\b.*\b(?:sang|toi|den|vao)\b/.test(f)) return false;
  return RECORD_SIGNAL_RE.test(fSafe);
}

const INCOME_RE = /\b(?:luong|nhan luong|thuong|thu nhap|khoan thu|tien thu|ban hang|ban do|duoc tang|hoan tien|(?:me|bo|ba|ong|anh|chi|co|chu|di|bac|ban)\s+cho|duoc\s+cho)\b/u;

const CATEGORY_KEYWORDS: ReadonlyArray<[RegExp, string]> = [
  [/\b(?:luong|nhan luong|thuong|thu nhap|khoan thu|tien thu|ban hang|(?:me|bo|ba|ong|anh|chi|co|chu|di|bac|ban)\s+cho|duoc\s+cho)\b/u, 'Thu nhập'],
  [/\b(?:co phieu|chung khoan|trai phieu|chung chi quy|etf|dau tu)\b/u, 'Đầu tư'],
  [/\b(?:an |uong|pho|com|bun|mi|hu tieu|banh|ca phe|cafe|coffee|tra sua|tra da|tra chanh|nuoc mia|sinh to|nuoc ep|nhau|quan an|nha hang|highlands|phuc long|starbucks|lotte|kfc|jollibee|fujimart|sieu thi|winmart|coopmart|bach hoa xanh)\b/u, 'Ăn uống'],
  [/\b(?:xang|do xang|grab|be\b|gojek|taxi|xe om|gui xe|ve xe|tau|may bay|xanh sm|di lai|sua xe)\b/u, 'Đi lại'],
  [/\b(?:dien|nuoc|internet|wifi|tien mang|evn|vnpt|(?:mang|internet|wifi|cuoc|tien)\s+fpt|fpt\s+(?:telecom|play|internet)|viettel|hoa don|cuoc|nap the|thue nha|thue tro|tien phong)\b/u, 'Hóa đơn'],
  [/\b(?:nha o|chung cu)\b/u, 'Nhà ở'],
  [/\b(?:thuoc|kham\b|kham benh|kham rang|bac si|benh vien|nha khoa|suc khoe|vitamin|gym)\b/u, 'Sức khỏe'],
  [/\b(?:hoc phi|sach|khoa hoc|giao duc|di thi|bang lai)\b/u, 'Giáo dục'],
  [/\b(?:xem phim|cgv|netflix|spotify|game|giai tri|du lich|karaoke)\b/u, 'Giải trí'],
  [/\b(?:mua|ao|quan|giay|tai nghe|laptop|dien thoai|shopee|lazada|tiki|mua sam)\b/u, 'Mua sắm'],
];

/** Câu tự nêu món đã mua ("đổ xăng", "ăn phở"), nên là một khoản mới chứ không phải phần trả lời còn thiếu. */
export const namesPurchase = (text: string): boolean => {
  const f = fold(text).replace(/\bmua\b/g, ' ');
  return CATEGORY_KEYWORDS.some(([re]) => re.test(f));
};

const HISTORY_STOPWORDS = new Set([
  'sang', 'trua', 'chieu', 'ngay', 'tuan', 'thang', 'truoc', 'tien', 'khoan', 'thanh', 'toan',
  'giao', 'dich', 'khong', 'phai', 'muoi', 'tram', 'nghin', 'ngan', 'trieu', 'canh', 'dong', 'chuc', 'ruoi', 'cung', 'viec', 'hang',
]);

function collectLedgerCategories(factsPayload: any): string[] {
  const out = new Map<string, string>();
  const add = (raw: unknown) => {
    const s = String(raw ?? '').trim();
    if (!s || s === 'Chưa phân loại') return;
    const key = fold(s);
    if (!out.has(key)) out.set(key, s);
  };
  for (const e of Array.isArray(factsPayload?.events) ? factsPayload.events : []) {
    add((e?.payload ?? e)?.category);
  }
  for (const b of Array.isArray(factsPayload?.budgets) ? factsPayload.budgets : []) {
    const cats = (b?.payload ?? b)?.categories;
    if (Array.isArray(cats)) {
      for (const c of cats) add(c?.category);
    }
  }
  return [...out.values()];
}

/** Danh mục có sẵn trên giao diện (features/Transactions.tsx, Budget). */
const STANDARD_CATEGORIES = ['Ăn uống', 'Cà phê', 'Đi lại', 'Nhà ở', 'Hóa đơn', 'Mua sắm', 'Sức khỏe', 'Giải trí', 'Giáo dục', 'Dịch vụ số', 'Gia đình & Bạn bè', 'Phí', 'Khác'];

/**
 * Tên danh mục cho ngân sách: dùng đúng cách viết đang có trong sổ ("cà phê" -> "Cà phê"), để khoản chi khớp được với ngân sách.
 * `used`: sổ đã có khoản chi nào thuộc danh mục này chưa.
 */
export function resolveBudgetCategory(raw: string, factsPayload: any): { category: string; used: boolean } {
  const wanted = raw.trim().replace(/\s+/g, ' '), key = fold(wanted);
  const known = [...collectLedgerCategories(factsPayload), ...STANDARD_CATEGORIES].find((c) => fold(c) === key);
  const used = (Array.isArray(factsPayload?.events) ? factsPayload.events : []).some((e: any) => {
    const p = e?.payload ?? e;
    return p?.kind === 'expense' && p.posting === 'posted' && fold(String(p.category ?? '')) === key;
  });
  return { category: known ?? wanted.charAt(0).toLocaleUpperCase('vi') + wanted.slice(1), used };
}

function resolveCategoryChain(
  clause: string,
  kind: 'income' | 'expense',
  factsPayload: any,
  merchantAliases: Array<{ rawPattern: string; canonicalName?: string; defaultCategory?: string }>,
): string | null {
  const f = fold(clause);
  const explicitCatMatch = clause.match(/\(danh mục\s+([^)]+)\)/i);
  if (explicitCatMatch) return explicitCatMatch[1]!.trim();

  // 1. User learned rules
  for (const rule of merchantAliases) {
    if (!rule.defaultCategory) continue;
    const pat = fold(rule.rawPattern || '');
    const can = fold(rule.canonicalName || '');
    if ((pat && f.includes(pat)) || (can && f.includes(can))) return rule.defaultCategory;
  }

  // 1b. Khớp danh mục đang có trong sổ của người dùng (ưu tiên trước bảng từ khóa cứng)
  const ledgerCats = collectLedgerCategories(factsPayload);
  for (const cat of ledgerCats) {
    const cf = fold(cat);
    if (cf === 'ca phe' && /\b(?:ca phe|cafe|coffee|highlands|phuc long|starbucks|katinat|espresso|latte)\b/u.test(f)) return cat;
    if (cf === 'nha o' && /\b(?:tien nha|thue nha|thue tro|tien phong|nha o|chung cu)\b/u.test(f)) return cat;
    if (new RegExp(`(?:^|\\s)${cf.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|\\s)`, 'u').test(f)) return cat;
  }

  // 2. 90-day ledger history (distinctive merchant/description tokens only, skip stop/time/number words)
  const events: any[] = Array.isArray(factsPayload?.events) ? factsPayload.events : [];
  for (let i = events.length - 1; i >= 0; i--) {
    const p = events[i]?.payload ?? events[i];
    if (!p || p.posting !== 'posted' || p.kind !== kind) continue;
    const desc = fold(String(p.description ?? ''));
    const cat = String(p.category ?? '').trim();
    if (!desc || !cat || cat === 'Chưa phân loại') continue;
    const tokens = desc.split(/[\s,.*\-/()]+/).filter((w) => w.length >= 4 && !/^\d+$/.test(w) && !HISTORY_STOPWORDS.has(w));
    if (tokens.some((w) => new RegExp(`(?:^|\\s)${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|\\s)`, 'u').test(f))) return cat;
  }
  // 3. Deterministic keywords
  for (const [re, label] of CATEGORY_KEYWORDS) {
    if (re.test(f)) return label;
  }
  return kind === 'income' ? 'Thu nhập' : null;
}

function resolveAccountChain(
  clause: string,
  category: string | null,
  factsPayload: any,
): { account: any | null; needAccountChoice: boolean; quickChoices: string[] } {
  const accounts: any[] = (Array.isArray(factsPayload?.accounts) ? factsPayload.accounts : []).filter(
    (a: any) => !(a?.payload?.archived ?? a?.archived),
  );
  if (!accounts.length) return { account: null, needAccountChoice: false, quickChoices: [] };
  const spendable = accounts.filter((a) => ['cash', 'bank', 'wallet'].includes(String(a?.payload?.kind ?? a?.kind ?? 'bank')));
  const pool = spendable.length ? spendable : accounts;
  const f = fold(clause);

  // 1. Explicit mention in text
  for (const a of pool) {
    const name = fold(String(a?.payload?.name ?? a?.name ?? ''));
    if (name && (f.includes(name) || (/\bmomo\b/.test(f) && name.includes('momo')) || (/\bzalo/.test(f) && name.includes('zalo')) || (/\btien mat\b|\bcash\b/.test(f) && name.includes('tien mat')))) {
      return { account: a, needAccountChoice: false, quickChoices: [] };
    }
  }
  if (pool.length === 1) return { account: pool[0], needAccountChoice: false, quickChoices: [] };

  // 2. Most frequently used account for that category
  const events: any[] = Array.isArray(factsPayload?.events) ? factsPayload.events : [];
  if (category) {
    const counts = new Map<string, number>();
    for (const raw of events) {
      const p = raw?.payload ?? raw;
      if (p?.category === category && p?.accountId) {
        counts.set(String(p.accountId), (counts.get(String(p.accountId)) ?? 0) + 1);
      }
    }
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top) {
      const found = pool.find((a) => a.id === top[0]);
      if (found) return { account: found, needAccountChoice: false, quickChoices: [] };
    }
  }

  // 3. Multiple accounts & no hint/history -> ask user with up to 4 quick choices
  return {
    account: null,
    needAccountChoice: true,
    quickChoices: pool.slice(0, 4).map((a) => String(a?.payload?.name ?? a?.name ?? a.id)),
  };
}

/** Tiền hiện có tới hết hôm nay, cùng cách cộng với Tổng quan: gồm điều chỉnh và đầu tư, không gồm giao dịch ghi ngày tương lai. */
export function computeSpendableCashVnd(factsPayload: any, clockIso: string): bigint {
  const ledger = { ...ledgerFromFacts(factsPayload), goals: [] };
  return [...accountAvailableBalances(ledger, vnTodayIso(clockIso)).values()].reduce((sum, balance) => sum + balance, 0n);
}

export interface NaturalRecordRouterHints {
  amountVnd?: number | null;
  category?: string | null;
  kind?: 'expense' | 'income' | null;
  description?: string | null;
  periodText?: string | null;
  forceRecord?: boolean;
}

export type NaturalRecordParseResult =
  | { kind: 'need_input'; needInput: NeedInputResult; quickChoices: string[] }
  | { kind: 'proposals'; proposals: ToolCallProposal[]; totalVnd: bigint; selfCorrected: boolean };

function findExplicitAccountInText(raw: string, factsPayload: any): any | null {
  const accounts: any[] = (Array.isArray(factsPayload?.accounts) ? factsPayload.accounts : []).filter(
    (a: any) => !(a?.payload?.archived ?? a?.archived),
  );
  const spendable = accounts.filter((a) => ['cash', 'bank', 'wallet'].includes(String(a?.payload?.kind ?? a?.kind ?? 'bank')));
  const pool = spendable.length ? spendable : accounts;
  const f = fold(raw);
  for (const a of pool) {
    const name = fold(String(a?.payload?.name ?? a?.name ?? ''));
    if (name && (f.includes(name) || (/\bmomo\b/.test(f) && name.includes('momo')) || (/\bzalo/.test(f) && name.includes('zalo')) || (/\btien mat\b|\bcash\b/.test(f) && name.includes('tien mat')))) {
      return a;
    }
  }
  return null;
}

export function parseNaturalRecordUtterance(input: {
  text: string;
  clockIso: string;
  factsPayload: any;
  merchantAliases?: Array<{ rawPattern: string; canonicalName?: string; defaultCategory?: string }>;
  workspaceVersion: number;
  routerHints?: NaturalRecordRouterHints;
}): NaturalRecordParseResult | null {
  const hints = input.routerHints;
  if (isPriorTransactionCorrectionRequest(input.text) || isInternalTransferOrAtmWithdrawal(input.text) || isThirdPartyTransferRequest(input.text)) {
    return null;
  }
  if (hints?.forceRecord) {
    const { effectiveText } = extractSelfCorrectedText(input.text);
    const f = fold(effectiveText);
    if (!f || QUESTION_BLOCK_RE.test(f) || ACCENTED_HOW_MUCH_RE.test(effectiveText) || isUnclearOrGibberishInput(effectiveText)) {
      return null;
    }
  } else if (!looksLikeNaturalRecordRequest(input.text)) {
    return null;
  }

  const correction = extractSelfCorrectedText(input.text);
  const clauses = splitNaturalRecordClauses(input.text);
  if (!clauses.length) return null;

  const sentenceAccount = findExplicitAccountInText(input.text, input.factsPayload);
  const parsedItems: Array<{
    clause: string;
    amount: bigint;
    kind: 'income' | 'expense';
    category: string;
    date: string;
    account: any | null;
    needAccountChoice: boolean;
    quickChoices: string[];
  }> = [];

  for (let idx = 0; idx < clauses.length; idx++) {
    const clause = clauses[idx]!;
    let amount = parseVietnameseMoneyVnd(clause);
    if ((!amount || amount <= 0n) && clauses.length === 1 && hints?.amountVnd && hints.amountVnd > 0) {
      amount = BigInt(Math.round(hints.amountVnd));
    }
    if (!amount || amount <= 0n) {
      return {
        kind: 'need_input',
        needInput: {
          code: 'NEED_INPUT',
          missingFields: ['amountVnd'],
          prompt: `Bạn muốn ghi số tiền bao nhiêu đồng cho khoản "${clause}"?`,
        },
        quickChoices: [],
      };
    }

    const kind: 'income' | 'expense' =
      INCOME_RE.test(fold(clause)) || (clauses.length === 1 && hints?.kind === 'income') ? 'income' : 'expense';
    let category = resolveCategoryChain(clause, kind, input.factsPayload, input.merchantAliases ?? []);
    if (!category && clauses.length === 1 && hints?.category && !/\bdi cho\b/.test(fold(clause))) {
      category = hints.category.trim() || null;
    }
    if (!category) {
      return {
        kind: 'need_input',
        needInput: {
          code: 'NEED_INPUT',
          missingFields: ['category'],
          prompt: `Khoản "${clause}" (${fmtVnd(amount)}) thuộc danh mục nào (VD: Ăn uống, Đi lại, Mua sắm, Hóa đơn)?`,
        },
        quickChoices: ['Ăn uống', 'Đi lại', 'Mua sắm', 'Hóa đơn'],
      };
    }

    const date = parseVietnameseRelativeDate(clause, input.clockIso);
    if (!date) {
      return {
        kind: 'need_input',
        needInput: {
          code: 'NEED_INPUT',
          missingFields: ['date'],
          prompt: `Khoản "${clause}" (${fmtVnd(amount)}) phát sinh ngày nào cụ thể (VD: hôm qua, 14/12 hoặc dd/mm/yyyy)?`,
        },
        quickChoices: ['Hôm qua', 'Hôm kia'],
      };
    }

    const accRes = sentenceAccount
      ? { account: sentenceAccount, needAccountChoice: false, quickChoices: [] }
      : resolveAccountChain(clause, category, input.factsPayload);

    parsedItems.push({
      clause,
      amount,
      kind,
      category,
      date,
      account: accRes.account,
      needAccountChoice: accRes.needAccountChoice,
      quickChoices: accRes.quickChoices,
    });
  }

  const missingAcc = parsedItems.find((it) => it.needAccountChoice || !it.account);
  if (missingAcc) {
    const prompt =
      parsedItems.length === 1
        ? `Bạn chi khoản ${fmtVnd(missingAcc.amount)} (${missingAcc.category}) từ tài khoản nào?`
        : `Bạn chi ${parsedItems.length} khoản (${parsedItems.map((it) => `${fmtVnd(it.amount)} ${it.category}`).join(' và ')}) từ tài khoản nào?`;
    return {
      kind: 'need_input',
      needInput: { code: 'NEED_INPUT', missingFields: ['accountId'], prompt },
      quickChoices: missingAcc.quickChoices,
    };
  }

  const currentCash = computeSpendableCashVnd(input.factsPayload, input.clockIso);
  let runningCash = currentCash;
  const proposals: ToolCallProposal[] = [];

  for (let idx = 0; idx < parsedItems.length; idx++) {
    const item = parsedItems[idx]!;
    const accName = String(item.account?.payload?.name ?? item.account?.name ?? 'Tài khoản chính');
    const nextCash = item.kind === 'income' ? runningCash + item.amount : runningCash - item.amount;
    const desc =
      item.clause
        .replace(/\(danh mục\s+[^)]+\)/gi, '')
        .replace(/^(?:ghi|thêm|nhập)\s+/iu, '')
        .trim()
        .slice(0, 200) || item.category;
    const checks = detectDuplicateAndAnomaly({ factsPayload: input.factsPayload, accountId: item.account.id, amountVnd: item.amount, date: item.date, category: item.category, description: desc, kind: item.kind });
    const provenance = buildSourceProvenance({ source: 'chat', selfCorrected: correction.selfCorrected });

    proposals.push({
      id: `nat-${Date.now()}-${idx}`,
      name: 'add_transaction',
      title: `Xem trước ${item.kind === 'income' ? 'Thu nhập' : 'Chi tiêu'}: ${fmtVnd(item.amount)}`,
      summary: `"${desc}" · ${item.category} · ${accName} · ${fmtVnDate(item.date)}`,
      requiresConfirmation: true,
      args: {
        accountId: item.account.id,
        kind: item.kind,
        amountVnd: Number(item.amount),
        category: item.category,
        description: desc,
        date: item.date,
        source: provenance.source,
        fieldConfidence: provenance.fieldConfidence,
        expectedWorkspaceVersion: input.workspaceVersion,
        expectedCashVnd: String(runningCash),
        expiresAt: new Date(Date.now() + 24 * 3600_000).toISOString(),
      },
      impactPreview: [
        { label: 'Số tiền', value: fmtVnd(item.amount), tone: item.kind === 'income' ? 'positive' : 'warning' },
        { label: 'Danh mục', value: item.category, tone: 'info' },
        { label: 'Tài khoản', value: accName, tone: 'info' },
        { label: 'Tiền hiện có', value: `${fmtVnd(runningCash)} → ${fmtVnd(nextCash)}`, tone: 'info' },
        ...(checks.duplicateWarning ? [{ label: 'Cảnh báo trùng', value: checks.duplicateWarning, tone: 'warning' as const }] : []),
        ...(checks.anomalyWarning ? [{ label: 'Số tiền bất thường', value: checks.anomalyWarning, tone: 'warning' as const }] : []),
      ],
    });
    runningCash = nextCash;
  }

  return {
    kind: 'proposals',
    proposals,
    totalVnd: proposals.reduce((s, p) => s + BigInt(Math.round(Number(p.args.amountVnd ?? 0))), 0n),
    selfCorrected: correction.selfCorrected,
  };
}

export function checkProposalFreshness(
  factsPayload: any,
  workspaceVersion: number,
  args: Record<string, unknown>,
  clockIso: string,
):
  | { stale: false }
  | {
      stale: true;
      expectedWorkspaceVersion: number;
      currentWorkspaceVersion: number;
      expectedCashVnd: string | null;
      currentCashVnd: string;
      message: string;
    } {
  const expVer = args.expectedWorkspaceVersion;
  if (expVer === undefined || expVer === null || !Number.isFinite(Number(expVer))) {
    return { stale: false };
  }
  const expectedVerNum = Number(expVer);
  if (expectedVerNum === workspaceVersion) return { stale: false };
  const currentCash = String(computeSpendableCashVnd(factsPayload, clockIso));
  const expectedCash = typeof args.expectedCashVnd === 'string' ? args.expectedCashVnd : null;
  return {
    stale: true,
    expectedWorkspaceVersion: expectedVerNum,
    currentWorkspaceVersion: workspaceVersion,
    expectedCashVnd: expectedCash,
    currentCashVnd: currentCash,
    message: `Dữ liệu sổ đã thay đổi (phiên bản ${expectedVerNum} → ${workspaceVersion}${expectedCash ? `, số dư ${fmtVnd(BigInt(expectedCash))} → ${fmtVnd(BigInt(currentCash))}` : ''}). Kiểm tra lại bản xem trước trước khi ghi.`,
  };
}

export async function tryHandleNaturalRecording(params: {
  tx?: Tx | null;
  workspaceId: string;
  workspaceVersion: number;
  clockIso: string;
  question: string;
  factsPayload: any;
  isReadOnly?: boolean;
  routerHints?: NaturalRecordRouterHints;
}): Promise<AiAgentResponse | null> {
  const aliases = params.tx
    ? await safeSubquery(params.tx, 'nat_rec_aliases', () => loadLearnedMerchantAliases(params.tx!, params.workspaceId), [])
    : [];

  const parsed = parseNaturalRecordUtterance({
    text: params.question,
    clockIso: params.clockIso,
    factsPayload: params.factsPayload,
    merchantAliases: aliases,
    workspaceVersion: params.workspaceVersion,
    routerHints: params.routerHints,
  });
  if (!parsed) return null;

  const turnId = `turn-${Date.now()}`;
  if (params.isReadOnly) {
    return {
      mode: 'react_agent',
      turnId,
      conclusion: 'Mức quyền Trợ lý đang là Chỉ đọc.',
      narrative: 'Chế độ Chỉ đọc không tạo đề xuất ghi giao dịch. Hãy bật mức Cùng làm để xem trước và xác nhận.',
      model: 'rule-parser-v1',
      piiRedaction: { redactedCount: 0, redactedTypes: [] },
      outputVerified: true,
      toolsUsed: ['natural_record_parser'],
      toolCalls: [],
      suggestedFollowUps: [],
    };
  }

  if (parsed.kind === 'need_input') {
    return {
      mode: 'react_agent',
      turnId,
      conclusion: 'Cần bổ sung thông tin để ghi giao dịch.',
      narrative: parsed.needInput.prompt,
      model: 'rule-parser-v1',
      piiRedaction: { redactedCount: 0, redactedTypes: [] },
      outputVerified: true,
      needInput: parsed.needInput,
      toolsUsed: ['natural_record_parser'],
      toolCalls: [],
      suggestedFollowUps: parsed.quickChoices,
    };
  }

  const labelList = parsed.proposals.map((p) => `${fmtVnd(Number(p.args.amountVnd))} (${String(p.args.category)})`).join(', ');
  return {
    mode: 'tool_proposal',
    turnId,
    conclusion: `Đã dựng ${parsed.proposals.length} bản xem trước (chưa ghi vào sổ).`,
    narrative: `Mình hiểu khoản ${labelList}. Kiểm tra chi tiết và bấm xác nhận để ghi vào sổ nhé.`,
    model: 'rule-parser-v1',
    piiRedaction: { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: ['natural_record_parser'],
    toolCalls: parsed.proposals,
    suggestedFollowUps: [],
  };
}
