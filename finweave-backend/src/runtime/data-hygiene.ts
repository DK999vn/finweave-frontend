import { vnTodayIso } from './vn-date.ts';

export type NeedTier = 'needs' | 'wants' | 'unexpected';

export interface MerchantAliasRule {
  id: string;
  rawPattern: string;
  canonicalName: string;
  defaultCategory?: string;
  needTier?: NeedTier;
  learnedFromUser?: boolean;
  hitCount?: number;
  updatedAt?: string;
}

export interface NormalizedMerchantResult {
  canonical: string;
  matchedPattern: string | null;
  suggestedCategory: string | null;
  needTier: NeedTier;
  learned: boolean;
  changed: boolean;
}

export interface HygieneEventInput {
  id: string;
  date: string;
  kind: string;
  amountVnd: number;
  category: string;
  description: string;
  accountId?: string;
  posting?: string;
  reversalOf?: string;
  reference?: string;
}

export type HygieneIssueType = 'dirty_merchant' | 'uncategorized' | 'possible_duplicate' | 'ocr_outlier';

export interface HygieneIssue {
  id: string;
  type: HygieneIssueType;
  severity: 'high' | 'medium' | 'low';
  eventId: string;
  relatedEventId?: string;
  date: string;
  amountVnd: number;
  currentCategory: string;
  currentDescription: string;
  suggestedCategory?: string;
  suggestedCanonicalMerchant?: string;
  suggestedDescription?: string;
  suggestedAmountVnd?: number;
  reason: string;
}

export interface HygieneScanResult {
  totalScanned: number;
  issueCount: number;
  healthScore: number;
  summaryByType: Record<HygieneIssueType, number>;
  issues: HygieneIssue[];
}

export const foldHygieneText = (s: string): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const DEFAULT_MERCHANT_ALIASES: readonly MerchantAliasRule[] = [
  { id: 'def-grabfood', rawPattern: 'GRABFOOD', canonicalName: 'Grab', defaultCategory: 'Ăn uống', needTier: 'wants' },
  { id: 'def-grab-corp', rawPattern: 'CONG TY TNHH GRAB', canonicalName: 'Grab', defaultCategory: 'Đi lại', needTier: 'needs' },
  { id: 'def-grab-star', rawPattern: 'GRAB*', canonicalName: 'Grab', defaultCategory: 'Đi lại', needTier: 'needs' },
  { id: 'def-grab', rawPattern: 'GRAB', canonicalName: 'Grab', defaultCategory: 'Đi lại', needTier: 'needs' },
  { id: 'def-fujimart-st', rawPattern: 'SIEU THI FUJIMART', canonicalName: 'FujiMart', defaultCategory: 'Ăn uống', needTier: 'needs' },
  { id: 'def-fujimart', rawPattern: 'FUJIMART', canonicalName: 'FujiMart', defaultCategory: 'Ăn uống', needTier: 'needs' },
  { id: 'def-fjm', rawPattern: 'FJM', canonicalName: 'FujiMart', defaultCategory: 'Ăn uống', needTier: 'needs' },
  { id: 'def-winmart', rawPattern: 'WINMART', canonicalName: 'WinMart', defaultCategory: 'Ăn uống', needTier: 'needs' },
  { id: 'def-coopmart', rawPattern: 'CO.OPMART', canonicalName: 'Co.opmart', defaultCategory: 'Ăn uống', needTier: 'needs' },
  { id: 'def-coopmart2', rawPattern: 'COOPMART', canonicalName: 'Co.opmart', defaultCategory: 'Ăn uống', needTier: 'needs' },
  { id: 'def-aeon', rawPattern: 'AEON', canonicalName: 'AEON', defaultCategory: 'Mua sắm', needTier: 'needs' },
  { id: 'def-bhx', rawPattern: 'BACH HOA XANH', canonicalName: 'Bách Hóa Xanh', defaultCategory: 'Ăn uống', needTier: 'needs' },
  { id: 'def-circlek', rawPattern: 'CIRCLE K', canonicalName: 'Circle K', defaultCategory: 'Ăn uống', needTier: 'wants' },
  { id: 'def-hl-coffee', rawPattern: 'HL COFFEE', canonicalName: 'Highlands Coffee', defaultCategory: 'Ăn uống', needTier: 'wants' },
  { id: 'def-highlands', rawPattern: 'HIGHLANDS COFFEE', canonicalName: 'Highlands Coffee', defaultCategory: 'Ăn uống', needTier: 'wants' },
  { id: 'def-highlands-short', rawPattern: 'HIGHLANDS', canonicalName: 'Highlands Coffee', defaultCategory: 'Ăn uống', needTier: 'wants' },
  { id: 'def-phuclong', rawPattern: 'PHUC LONG', canonicalName: 'Phúc Long', defaultCategory: 'Ăn uống', needTier: 'wants' },
  { id: 'def-starbucks', rawPattern: 'STARBUCKS', canonicalName: 'Starbucks', defaultCategory: 'Ăn uống', needTier: 'wants' },
  { id: 'def-katinat', rawPattern: 'KATINAT', canonicalName: 'Katinat', defaultCategory: 'Ăn uống', needTier: 'wants' },
  { id: 'def-shopeefood', rawPattern: 'SHOPEEFOOD', canonicalName: 'ShopeeFood', defaultCategory: 'Ăn uống', needTier: 'wants' },
  { id: 'def-shopeepay', rawPattern: 'SHOPEEPAY', canonicalName: 'Shopee', defaultCategory: 'Mua sắm', needTier: 'wants' },
  { id: 'def-shopee', rawPattern: 'SHOPEE', canonicalName: 'Shopee', defaultCategory: 'Mua sắm', needTier: 'wants' },
  { id: 'def-lazada', rawPattern: 'LAZADA', canonicalName: 'Lazada', defaultCategory: 'Mua sắm', needTier: 'wants' },
  { id: 'def-tiki', rawPattern: 'TIKI', canonicalName: 'Tiki', defaultCategory: 'Mua sắm', needTier: 'wants' },
  { id: 'def-evn', rawPattern: 'EVN', canonicalName: 'EVN Điện lực', defaultCategory: 'Hóa đơn', needTier: 'needs' },
  { id: 'def-sawaco', rawPattern: 'SAWACO', canonicalName: 'Sawaco Nước sạch', defaultCategory: 'Hóa đơn', needTier: 'needs' },
  { id: 'def-vnpt', rawPattern: 'VNPT', canonicalName: 'VNPT Internet', defaultCategory: 'Hóa đơn', needTier: 'needs' },
  { id: 'def-fpt', rawPattern: 'FPT TELECOM', canonicalName: 'FPT Telecom', defaultCategory: 'Hóa đơn', needTier: 'needs' },
  { id: 'def-viettel', rawPattern: 'VIETTEL', canonicalName: 'Viettel', defaultCategory: 'Hóa đơn', needTier: 'needs' },
  { id: 'def-apple', rawPattern: 'APPLE SERVICES', canonicalName: 'Apple Services', defaultCategory: 'Dịch vụ số', needTier: 'wants' },
  { id: 'def-googleone', rawPattern: 'GOOGLE ONE', canonicalName: 'Google One', defaultCategory: 'Dịch vụ số', needTier: 'wants' },
  { id: 'def-netflix', rawPattern: 'NETFLIX', canonicalName: 'Netflix', defaultCategory: 'Dịch vụ số', needTier: 'wants' },
  { id: 'def-spotify', rawPattern: 'SPOTIFY', canonicalName: 'Spotify', defaultCategory: 'Dịch vụ số', needTier: 'wants' },
  { id: 'def-traveloka', rawPattern: 'TRAVELOKA', canonicalName: 'Traveloka', defaultCategory: 'Giải trí', needTier: 'wants' },
  { id: 'def-vna', rawPattern: 'VIETNAM AIRLINES', canonicalName: 'Vietnam Airlines', defaultCategory: 'Đi lại', needTier: 'wants' },
  { id: 'def-vietjet', rawPattern: 'VIETJET', canonicalName: 'Vietjet Air', defaultCategory: 'Đi lại', needTier: 'wants' },
  { id: 'def-momo', rawPattern: 'MOMO', canonicalName: 'MoMo', defaultCategory: 'Khác', needTier: 'needs' },
  { id: 'def-zalopay', rawPattern: 'ZALOPAY', canonicalName: 'ZaloPay', defaultCategory: 'Khác', needTier: 'needs' },
];

function stripTagPrefix(raw: string): string {
  return String(raw ?? '')
    .replace(/^\[#[^\]]+\]\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchesAliasPattern(foldedText: string, pattern: string): boolean {
  const foldedPat = foldHygieneText(pattern).trim();
  if (!foldedPat) return false;
  if (foldedPat.endsWith('*')) {
    const stem = foldedPat.slice(0, -1);
    return new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(stem)}(?:\\*|[a-z0-9-])`, 'i').test(foldedText);
  }
  return new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(foldedPat)}(?:$|[^a-z0-9])`, 'i').test(foldedText);
}

/**
 * Classifies an expense into Needs / Wants / Unexpected based on category and Vietnamese cues.
 */
export function classifyNeedTier(category: string, description = ''): NeedTier {
  const cat = foldHygieneText(category);
  const desc = foldHygieneText(description);
  const combined = `${cat} ${desc}`.trim();

  if (/\b(sua chua|cap cuu|vien phi|phat nguoi|den bu|dot xuat|bat ngo|unexpected|hong xe|bao hanh ngoai)\b/.test(combined)) {
    return 'unexpected';
  }
  if (
    /\b(hoa don|nha cua|tien nha|thue nha|dien|nuoc|internet|suc khoe|benh vien|thuoc|y te|giao duc|hoc phi|bao hiem|phi|sieu thi|cho|gao|thit|rau|sua|nuoc khoang|nuoc dua)\b/.test(
      combined,
    ) ||
    cat === 'di lai'
  ) {
    return 'needs';
  }
  if (
    /\b(ca phe|cafe|coffee|tra sua|tra thai|banh quy|socola|keo|nha hang|an vat|giai tri|du lich|thoi trang|my pham|dich vu so|netflix|spotify|youtube|icloud|mua sam)\b/.test(
      combined,
    )
  ) {
    return 'wants';
  }
  if (cat === 'an uong') return 'needs';
  return 'wants';
}

/**
 * Normalizes messy bank/receipt merchant descriptions into canonical brand entities.
 * User-learned rules take priority over built-in defaults.
 */
export function normalizeMerchantName(
  rawText: string,
  learnedRules: readonly MerchantAliasRule[] = [],
): NormalizedMerchantResult {
  const stripped = stripTagPrefix(rawText);
  const folded = foldHygieneText(stripped);
  const sortedLearned = [...learnedRules].sort((a, b) => b.rawPattern.length - a.rawPattern.length);
  const sortedDefaults = [...DEFAULT_MERCHANT_ALIASES].sort((a, b) => b.rawPattern.length - a.rawPattern.length);

  for (const rule of sortedLearned) {
    if (matchesAliasPattern(folded, rule.rawPattern)) {
      const hasExactCanonical = new RegExp(`(?:^|\\s)${escapeRegExp(rule.canonicalName)}(?=\\s|·|-|$)`).test(stripped);
      return {
        canonical: rule.canonicalName,
        matchedPattern: rule.rawPattern,
        suggestedCategory: rule.defaultCategory ?? null,
        needTier: rule.needTier ?? classifyNeedTier(rule.defaultCategory ?? '', stripped),
        learned: true,
        changed: !hasExactCanonical,
      };
    }
  }

  for (const rule of sortedDefaults) {
    if (matchesAliasPattern(folded, rule.rawPattern)) {
      const hasExactCanonical = new RegExp(`(?:^|\\s)${escapeRegExp(rule.canonicalName)}(?=\\s|·|-|$)`).test(stripped);
      return {
        canonical: rule.canonicalName,
        matchedPattern: rule.rawPattern,
        suggestedCategory: rule.defaultCategory ?? null,
        needTier: rule.needTier ?? classifyNeedTier(rule.defaultCategory ?? '', stripped),
        learned: false,
        changed: !hasExactCanonical,
      };
    }
  }

  return {
    canonical: stripped,
    matchedPattern: null,
    suggestedCategory: null,
    needTier: classifyNeedTier('', stripped),
    learned: false,
    changed: false,
  };
}

/**
 * Upserts a user correction rule so future transactions from the same pattern auto-normalize.
 */
export function learnMerchantCorrection(
  existingRules: readonly MerchantAliasRule[],
  input: {
    id?: string;
    rawPattern: string;
    canonicalName: string;
    defaultCategory?: string;
    needTier?: NeedTier;
    nowIso?: string;
  },
): { rule: MerchantAliasRule; rules: MerchantAliasRule[] } {
  const normalizedPattern = foldHygieneText(input.rawPattern).replace(/\s+/g, ' ').trim().toUpperCase();
  const canonicalName = String(input.canonicalName ?? '').replace(/\s+/g, ' ').trim();
  if (!normalizedPattern || !canonicalName) {
    throw new Error('MERCHANT_RULE_INVALID');
  }
  const now = input.nowIso ?? new Date().toISOString();
  const idx = existingRules.findIndex(
    (r) => foldHygieneText(r.rawPattern).replace(/\s+/g, ' ').trim().toUpperCase() === normalizedPattern,
  );
  const next = [...existingRules];
  const inferredTier = input.needTier ?? classifyNeedTier(input.defaultCategory ?? '', canonicalName);

  if (idx >= 0) {
    const updated: MerchantAliasRule = {
      ...next[idx],
      rawPattern: normalizedPattern,
      canonicalName,
      defaultCategory: input.defaultCategory ?? next[idx].defaultCategory,
      needTier: inferredTier,
      learnedFromUser: true,
      hitCount: (next[idx].hitCount ?? 1) + 1,
      updatedAt: now,
    };
    next[idx] = updated;
    return { rule: updated, rules: next };
  }

  const created: MerchantAliasRule = {
    id: input.id ?? `m_rule_${Math.random().toString(36).slice(2, 10)}`,
    rawPattern: normalizedPattern,
    canonicalName,
    defaultCategory: input.defaultCategory,
    needTier: inferredTier,
    learnedFromUser: true,
    hitCount: 1,
    updatedAt: now,
  };
  next.unshift(created);
  return { rule: created, rules: next };
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function daysBetweenIso(a: string, b: string): number {
  const ta = Date.parse(`${a}T00:00:00Z`);
  const tb = Date.parse(`${b}T00:00:00Z`);
  if (!Number.isFinite(ta) || !Number.isFinite(tb)) return 999;
  return Math.round(Math.abs(ta - tb) / 86400000);
}

/** Từ khóa để đoán danh mục khoản chi, viết có dấu, xét từ trên xuống. */
const CATEGORY_WORDS: readonly [category: string, words: string][] = [
  ['Nhà ở', 'tiền nhà(?! hàng)|thuê nhà|tiền trọ|thuê trọ|tiền phòng'],
  ['Hóa đơn', 'tiền điện|tiền nước|điện nước|tiền mạng|hóa đơn|hoá đơn'],
  ['Ăn uống', 'cơm|phở|bún|trà|cà phê|cafe|nước(?! (?:rửa|giặt|xả|hoa))|bánh|thịt|rau|siêu thị|nhà hàng|ăn'],
  ['Đi lại', 'xăng|gửi xe|taxi|grab|vé xe|vé máy bay|cầu đường'],
  ['Hóa đơn', 'điện(?! (?:thoại|máy))|nạp (?:tiền )?điện thoại|internet|wifi|cước'],
  ['Sức khỏe', 'thuốc|khám|bệnh viện|khẩu trang|vitamin'],
  ['Mua sắm', 'áo|quần|giấy|rửa chén|giấy vệ sinh|mua'],
];

/** Ghi chú có dấu thì so cả dấu ("trả" khác "trà", "phố" khác "phở"); gõ không dấu thì so theo chữ đã bỏ dấu. */
function hasWords(description: string, words: string): boolean {
  const lower = description.normalize('NFC').toLowerCase();
  const plain = foldHygieneText(description);
  const accented = lower !== plain;
  const text = accented ? lower : plain.replace(/\btra (?=(?:tien|no|gop|lai|phi|luong|hoa don)\b)/g, '');
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${accented ? words : foldHygieneText(words)})(?![\\p{L}\\p{N}])`, 'u').test(text);
}

function inferCategoryFromText(description: string, kind: string, learnedRules: readonly MerchantAliasRule[]): string | undefined {
  if (kind === 'income') return hasWords(description, 'lương|thưởng|hoàn tiền|cổ tức') ? 'Thu nhập' : undefined;
  const norm = normalizeMerchantName(description, learnedRules);
  if (norm.suggestedCategory && norm.suggestedCategory !== 'Khác') return norm.suggestedCategory;
  return CATEGORY_WORDS.find(([, words]) => hasWords(description, words))?.[0];
}

/**
 * Scans posted ledger transactions for 4 data quality anomalies:
 * 1) OCR amount/date outliers, 2) cross-source ±1 day duplicates,
 * 3) unnormalized dirty merchant strings, 4) uncategorized entries.
 */
export function detectOutlierAndQualityIssues(
  events: readonly HygieneEventInput[],
  options: {
    monthlyIncomeVnd?: number;
    learnedRules?: readonly MerchantAliasRule[];
    clockIso?: string;
  } = {},
): HygieneScanResult {
  const learnedRules = options.learnedRules ?? [];
  const todayIso = vnTodayIso(options.clockIso);
  const active = events.filter(
    (e) =>
      (e.posting ?? 'posted') === 'posted' &&
      !e.reversalOf &&
      e.kind !== 'opening' &&
      !/^\[ĐÃ (?:XÓA|HỦY)\]/i.test(e.description),
  );

  const expenses = active.filter((e) => e.kind === 'expense' && e.amountVnd > 0);
  const overallExpenseMedian = median(expenses.map((e) => e.amountVnd));
  const categoryAmounts = new Map<string, number[]>();
  for (const e of expenses) {
    const key = foldHygieneText(e.category || 'chua phan loai');
    const arr = categoryAmounts.get(key) ?? [];
    arr.push(e.amountVnd);
    categoryAmounts.set(key, arr);
  }

  const issues: HygieneIssue[] = [];
  const summaryByType: Record<HygieneIssueType, number> = {
    dirty_merchant: 0,
    uncategorized: 0,
    possible_duplicate: 0,
    ocr_outlier: 0,
  };

  // 1. OCR & Sanity Outlier Guard
  for (const e of active) {
    if (e.date && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && e.date > todayIso) {
      issues.push({
        id: `iss_future_${e.id}`,
        type: 'ocr_outlier',
        severity: 'high',
        eventId: e.id,
        date: e.date,
        amountVnd: e.amountVnd,
        currentCategory: e.category,
        currentDescription: e.description,
        reason: `Ngày giao dịch (${e.date}) nằm ở tương lai so với ngày hiện tại (${todayIso}).`,
      });
      summaryByType.ocr_outlier++;
      continue;
    }

    if (e.kind !== 'expense' || e.amountVnd <= 0) continue;
    const catKey = foldHygieneText(e.category || '');
    const peers = (categoryAmounts.get(catKey) ?? []).filter((v) => v !== e.amountVnd);
    const baseline = peers.length >= 2 ? median(peers) : expenses.length >= 3 ? overallExpenseMedian : 0;
    const isExemptBigCategory = /\b(nha cua|tien nha|thue nha|dau tu|xe|o to)\b/.test(catKey);
    const overCategorySpike = baseline > 0 && e.amountVnd > baseline * 5 && e.amountVnd >= 1_000_000;
    const overIncomeSpike =
      !isExemptBigCategory &&
      Number(options.monthlyIncomeVnd ?? 0) > 0 &&
      e.amountVnd > Number(options.monthlyIncomeVnd) * 0.5 &&
      e.amountVnd >= 5_000_000;

    if (overCategorySpike || overIncomeSpike) {
      const div1000 = Math.round(e.amountVnd / 1000);
      const suggestedAmountVnd =
        baseline > 0 && div1000 >= baseline * 0.2 && div1000 <= baseline * 5 ? div1000 : undefined;
      issues.push({
        id: `iss_outlier_${e.id}`,
        type: 'ocr_outlier',
        severity: 'high',
        eventId: e.id,
        date: e.date,
        amountVnd: e.amountVnd,
        currentCategory: e.category,
        currentDescription: e.description,
        suggestedAmountVnd,
        reason: overIncomeSpike
          ? `Số tiền (${e.amountVnd.toLocaleString('vi-VN')} ₫) vượt 50% thu nhập tháng — nghi ngờ lỗi đọc dư số 0 từ OCR.`
          : `Số tiền (${e.amountVnd.toLocaleString('vi-VN')} ₫) cao gấp >5 lần trung vị nhóm (${Math.round(baseline).toLocaleString('vi-VN')} ₫).`,
      });
      summaryByType.ocr_outlier++;
    }
  }

  // 2. Cross-source duplicate detection (±1 day, same kind & amount)
  const seenPairs = new Set<string>();
  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i];
      const b = active[j];
      if (a.kind !== b.kind || a.amountVnd !== b.amountVnd || a.amountVnd <= 0) continue;
      if (daysBetweenIso(a.date, b.date) > 1) continue;
      if (a.accountId && b.accountId && a.accountId !== b.accountId) continue;
      const pairKey = [a.id, b.id].sort().join('|');
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);
      issues.push({
        id: `iss_dup_${b.id}_${a.id}`,
        type: 'possible_duplicate',
        severity: 'medium',
        eventId: b.id,
        relatedEventId: a.id,
        date: b.date,
        amountVnd: b.amountVnd,
        currentCategory: b.category,
        currentDescription: b.description,
        reason: `Nghi ngờ trùng giao dịch ${b.amountVnd.toLocaleString('vi-VN')} ₫ trong ±1 ngày với "${a.description}".`,
      });
      summaryByType.possible_duplicate++;
    }
  }

  // 3. Dirty / unnormalized merchant names
  for (const e of active) {
    const norm = normalizeMerchantName(e.description, learnedRules);
    if (norm.matchedPattern && norm.changed) {
      const cleanRaw = stripTagPrefix(e.description);
      const suggestedDescription = cleanRaw
        .replace(new RegExp(escapeRegExp(norm.matchedPattern.replace(/\*$/, '')), 'i'), norm.canonical)
        .replace(/\s+/g, ' ')
        .trim();
      issues.push({
        id: `iss_merchant_${e.id}`,
        type: 'dirty_merchant',
        severity: 'low',
        eventId: e.id,
        date: e.date,
        amountVnd: e.amountVnd,
        currentCategory: e.category,
        currentDescription: e.description,
        suggestedCanonicalMerchant: norm.canonical,
        suggestedCategory: norm.suggestedCategory ?? undefined,
        suggestedDescription: suggestedDescription.startsWith(norm.canonical)
          ? suggestedDescription
          : `${norm.canonical} · ${cleanRaw}`.slice(0, 200),
        reason: `Tên thương hiệu "${cleanRaw}" nên chuẩn hóa về "${norm.canonical}".`,
      });
      summaryByType.dirty_merchant++;
    }
  }

  // 4. Uncategorized or clearly misfiled 'Khác' entries
  for (const e of active) {
    const catFold = foldHygieneText(e.category || '').trim();
    const inferred = inferCategoryFromText(e.description, e.kind, learnedRules);
    const isUnset = !catFold || catFold === 'chua phan loai' || catFold === 'uncategorized';
    const isMisfiledOther = catFold === 'khac' && Boolean(inferred && inferred !== 'Khác');
    if (isUnset || isMisfiledOther) {
      const suggestedCategory = inferred ?? (e.kind === 'income' ? 'Thu nhập' : 'Khác');
      issues.push({
        id: `iss_cat_${e.id}`,
        type: 'uncategorized',
        severity: 'medium',
        eventId: e.id,
        date: e.date,
        amountVnd: e.amountVnd,
        currentCategory: e.category || 'Chưa phân loại',
        currentDescription: e.description,
        suggestedCategory,
        reason: `Giao dịch chưa có danh mục chuẩn; AI đề xuất xếp vào "${suggestedCategory}".`,
      });
      summaryByType.uncategorized++;
    }
  }

  const penalty =
    summaryByType.ocr_outlier * 18 +
    summaryByType.possible_duplicate * 12 +
    summaryByType.uncategorized * 8 +
    summaryByType.dirty_merchant * 4;
  const healthScore = Math.max(0, Math.min(100, 100 - penalty));

  return {
    totalScanned: active.length,
    issueCount: issues.length,
    healthScore,
    summaryByType,
    issues,
  };
}
