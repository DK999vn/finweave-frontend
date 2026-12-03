import type { Tx } from './uow.ts';
import type { AiAgentResponse, NeedInputResult, ToolCallProposal } from './ai-function-calling.ts';
import { loadLearnedMerchantAliases } from './hygiene-service.ts';
import { safeSubquery } from './uow.ts';
import { buildSourceProvenance, detectDuplicateAndAnomaly } from './ai-record-checks.ts';
import { isUnclearOrGibberishInput } from './ai-smalltalk.ts';

const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

const fmtVnd = (amount: bigint | number): string =>
  `${new Intl.NumberFormat('vi-VN').format(typeof amount === 'bigint' ? amount : Math.round(amount))} ₫`;

const DIGIT_WORDS: Record<string, number> = {
  khong: 0, linh: 0, le: 0,
  mot: 1, muoi: 10,
  hai: 2, ba: 3, bon: 4, tu: 4,
  nam: 5, lam: 5,
  sau: 6, bay: 7,
  tam: 8, chin: 9,
};

const WORD_NUM_TOKEN = '(?:khong|linh|le|mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin|muoi|tram|chuc|ruoi)';
const CORRECTION_RE = /(?:^|[\s,….\-;!?]+)(a khong|y lon|nham|khoan da|khoan|sua lai|doi thanh|thoi bo|khong phai\b[^,.\n]{0,30}\bma la)(?:[\s,:.\-…!]+|$)/iu;

export interface SelfCorrectionResult {
  effectiveText: string;
  selfCorrected: boolean;
  discardedSegment?: string;
}

function stripTrailingMoneyPhrase(prefix: string): string {
  const f = fold(prefix);
  const tailPunct = `[\\s,….;:\\-!?]*$`;
  const patterns = [
    new RegExp(`\\s+(?:nua\\s+)?(?:${WORD_NUM_TOKEN}+\\s+)*(?:ty|ti|trieu|cu|chai|lit|xi|nghin|ngan|canh)(?:\\s+(?:ruoi|${WORD_NUM_TOKEN}+)){0,2}${tailPunct}`, 'iu'),
    new RegExp(`\\s+(?:${WORD_NUM_TOKEN}+\\s+)?tram\\s+(?:mot|ruoi|${WORD_NUM_TOKEN}+)${tailPunct}`, 'iu'),
    new RegExp(`\\s+(?:${WORD_NUM_TOKEN}+\\s+chuc)(?:\\s+${WORD_NUM_TOKEN}+)?${tailPunct}`, 'iu'),
    new RegExp(`\\s+\\d+(?:[.,]\\d+)*\\s*(?:ty|ti|trieu|tr|cu|chai|lit|xi|nghin|ngan|canh|k|dong|vnd|₫|d)?(?:\\s+(?:ruoi|\\d{1,2}))?${tailPunct}`, 'iu'),
  ];
  for (const re of patterns) {
    const m = re.exec(f);
    if (m && m.index !== undefined) {
      return prefix.slice(0, m.index).trim();
    }
  }
  return prefix.replace(/[\s,….\-;!?]+$/, '').trim();
}

export function extractSelfCorrectedText(raw: string): SelfCorrectionResult {
  const clean = String(raw ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!clean) return { effectiveText: '', selfCorrected: false };
  const folded = fold(clean);
  const reGlobal = new RegExp(CORRECTION_RE.source, 'giu');
  let lastMatch: RegExpExecArray | null = null;
  let m: RegExpExecArray | null;
  while ((m = reGlobal.exec(folded)) !== null) {
    lastMatch = m;
  }
  if (!lastMatch) return { effectiveText: clean, selfCorrected: false };

  const cutAt = lastMatch.index;
  const afterStart = lastMatch.index + lastMatch[0].length;
  const beforeRaw = clean.slice(0, cutAt).trim();
  const afterRaw = clean.slice(afterStart).replace(/^[,.;:\-…!\s]+/, '').trim();
  if (!afterRaw) return { effectiveText: clean, selfCorrected: false };

  const keptContext = stripTrailingMoneyPhrase(beforeRaw);
  const discardedSegment = beforeRaw.slice(keptContext.length).trim() || undefined;
  const effectiveText = keptContext ? `${keptContext} ${afterRaw}` : afterRaw;
  return { effectiveText, selfCorrected: true, discardedSegment };
}

function parseWordGroupUnder1000(foldedPhrase: string): number | null {
  const words = foldedPhrase.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  if (words.length === 1) {
    if (words[0] === 'tram') return 100;
    if (words[0] === 'chuc') return 10;
    return words[0]! in DIGIT_WORDS ? DIGIT_WORDS[words[0]!]! : null;
  }
  let total = 0;
  let i = 0;
  if (words[0] === 'tram') {
    total += 100;
    i = 1;
  } else if (words[1] === 'tram' && words[0]! in DIGIT_WORDS) {
    total += DIGIT_WORDS[words[0]!]! * 100;
    i = 2;
  }
  if (i >= words.length) return total > 0 ? total : null;

  const rest = words.slice(i);
  if (rest.length === 1) {
    if (rest[0] === 'ruoi' && total > 0) return total + 50;
    if (rest[0] === 'mot' && total >= 100) return total + 10;
    if (rest[0]! in DIGIT_WORDS) {
      const d = DIGIT_WORDS[rest[0]!]!;
      if (total >= 100 && d >= 1 && d <= 9) return total + d * 10;
      return total + d;
    }
    return null;
  }
  if (rest[0] === 'muoi' && rest.length <= 2) {
    if (rest[1] && !(rest[1] in DIGIT_WORDS)) return null;
    return total + 10 + (rest[1] ? DIGIT_WORDS[rest[1]]! : 0);
  }
  if (rest[1] === 'muoi' && rest[0]! in DIGIT_WORDS && rest.length <= 3) {
    if (rest[2] && !(rest[2] in DIGIT_WORDS)) return null;
    return total + DIGIT_WORDS[rest[0]!]! * 10 + (rest[2] ? DIGIT_WORDS[rest[2]]! : 0);
  }
  if (rest[1] === 'chuc' && rest[0]! in DIGIT_WORDS && rest.length === 2 && total === 0) {
    return DIGIT_WORDS[rest[0]!]! * 10;
  }
  if ((rest[0] === 'linh' || rest[0] === 'le') && rest.length === 2 && rest[1]! in DIGIT_WORDS) {
    return total + DIGIT_WORDS[rest[1]!]!;
  }
  if (rest.length === 2 && rest[0]! in DIGIT_WORDS && rest[1]! in DIGIT_WORDS) {
    const a = DIGIT_WORDS[rest[0]!]!;
    const b = DIGIT_WORDS[rest[1]!]!;
    if (a >= 2 && a <= 9 && b >= 1 && b <= 9) return total + a * 10 + b;
  }
  return null;
}

function scaleDecimalToVnd(literal: string, factor: bigint): bigint | null {
  const grouped = /^\d{1,3}(?:[.,]\d{3})+$/.test(literal);
  const normalized = grouped ? literal.replace(/[.,]/g, '') : literal.replace(',', '.');
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null;
  const [whole, frac = ''] = normalized.split('.');
  if (frac.length > 9) return null;
  const denom = 10n ** BigInt(frac.length);
  const num = BigInt(whole + frac) * factor;
  const rounded = (num + denom / 2n) / denom;
  return rounded > 0n && rounded <= 100_000_000_000_000n ? rounded : null;
}

export function parseVietnameseMoneyVnd(raw: string): bigint | null {
  const { effectiveText } = extractSelfCorrectedText(raw);
  const folded = fold(effectiveText);
  if (!folded) return null;

  // 1. Digit + big unit + ruoi/compact decimal: "2 cu ruoi", "2tr5", "1 lit ruoi", "2 xi ruoi"
  const compactMatch = folded.match(/(\d+)\s*(ty|ti|trieu|tr|cu|chai|lit|xi)\s*(ruoi|\d{1,2})\b/u);
  if (compactMatch) {
    const whole = BigInt(compactMatch[1]!);
    const u = compactMatch[2]!;
    const unitFactor =
      u === 'ty' || u === 'ti' ? 1_000_000_000n : u === 'lit' || u === 'xi' ? 100_000n : 1_000_000n;
    const tail = compactMatch[3]!;
    if (tail === 'ruoi') return whole * unitFactor + unitFactor / 2n;
    const scale = 10n ** BigInt(tail.length);
    return whole * unitFactor + (BigInt(tail) * unitFactor) / scale;
  }

  // 2. Digit + explicit currency/slang unit: "45k", "2,9 trieu", "45.000 d", "5 lit", "5 xi", "45 canh"
  const digitUnitRe = /((?:\d{1,3}(?:[.,]\d{3})+)|(?:\d+(?:[.,]\d+)?))\s*(ty|ti|trieu|tr|cu|chai|lit|xi|nghin|ngan|canh|k|dong|vnd|₫|d)(?=$|[\s,.?!;])/giu;
  const digitUnitMatches = [...folded.matchAll(digitUnitRe)];
  if (digitUnitMatches.length > 0) {
    const last = digitUnitMatches[digitUnitMatches.length - 1]!;
    const literal = last[1]!;
    const u = last[2]!;
    const factor =
      u === 'ty' || u === 'ti'
        ? 1_000_000_000n
        : u === 'trieu' || u === 'tr' || u === 'cu' || u === 'chai'
          ? 1_000_000n
          : u === 'lit' || u === 'xi'
            ? 100_000n
            : u === 'nghin' || u === 'ngan' || u === 'canh' || u === 'k'
              ? 1_000n
              : 1n;
    return scaleDecimalToVnd(literal, factor);
  }

  // 3. "nua trieu / nua cu / nua lit / nua xi"
  const halfMatch = folded.match(/\bnua\s+(ty|ti|trieu|cu|chai|lit|xi)\b/u);
  if (halfMatch) {
    const u = halfMatch[1]!;
    return u === 'ty' || u === 'ti' ? 500_000_000n : u === 'lit' || u === 'xi' ? 50_000n : 500_000n;
  }

  // 4. Word number + big unit (+ optional ruoi or subword): "hai cu ruoi", "mot trieu hai", "nam lit"
  const wordBigRe = new RegExp(
    `\\b((?:${WORD_NUM_TOKEN}\\s+)*${WORD_NUM_TOKEN})\\s+(ty|ti|trieu|cu|chai|lit|xi)(?:\\s+(ruoi|(?:${WORD_NUM_TOKEN}\\s+){0,2}${WORD_NUM_TOKEN}))?\\b`,
    'iu',
  );
  const wordBigMatch = wordBigRe.exec(folded);
  if (wordBigMatch) {
    const mainVal = parseWordGroupUnder1000(wordBigMatch[1]!);
    if (mainVal !== null && mainVal > 0) {
      const u = wordBigMatch[2]!;
      const baseMul = u === 'ty' || u === 'ti' ? 1_000_000_000n : u === 'lit' || u === 'xi' ? 100_000n : 1_000_000n;
      let total = BigInt(mainVal) * baseMul;
      const tail = wordBigMatch[3]?.trim();
      if (tail) {
        if (tail === 'ruoi') total += baseMul / 2n;
        else {
          const tv = parseWordGroupUnder1000(tail);
          if (tv !== null && tv > 0 && tv < 10) total += (BigInt(tv) * baseMul) / 10n;
          else if (tv !== null && tv >= 10 && tv < 1000) total += (BigInt(tv) * baseMul) / 100n;
        }
      }
      return total;
    }
  }

  // 5. Word number + thousand unit: "bon lam nghin", "bon muoi lam ngan", "tram mot canh"
  const wordKRe = new RegExp(`\\b((?:${WORD_NUM_TOKEN}\\s+){0,4}${WORD_NUM_TOKEN})\\s+(nghin|ngan|canh|k)\\b`, 'iu');
  const wordKMatch = wordKRe.exec(folded);
  if (wordKMatch) {
    const val = parseWordGroupUnder1000(wordKMatch[1]!);
    if (val !== null && val > 0) return BigInt(val) * 1_000n;
  }

  // 6. Spoken Vietnamese hundred shorthand without unit: "tram mot", "tram ruoi", "hai tram ruoi", "ba tram hai"
  const bareTramRe = new RegExp(`\\b((?:(?:${WORD_NUM_TOKEN})\\s+)?tram\\s+(?:mot|ruoi|${WORD_NUM_TOKEN}))\\b`, 'iu');
  const bareTramMatch = bareTramRe.exec(folded);
  if (bareTramMatch) {
    const val = parseWordGroupUnder1000(bareTramMatch[1]!);
    if (val !== null && val >= 100) return BigInt(val) * 1_000n;
  }

  // 6b. Spoken tens shorthand without unit: "bay chuc", "nam chuc" -> 70.000 d
  const bareChucRe = new RegExp(`\\b(${WORD_NUM_TOKEN}\\s+chuc)(?:\\s+(${WORD_NUM_TOKEN}))?\\b`, 'iu');
  const bareChucMatch = bareChucRe.exec(folded);
  if (bareChucMatch) {
    const base = parseWordGroupUnder1000(bareChucMatch[1]!);
    const extra = bareChucMatch[2] && bareChucMatch[2] in DIGIT_WORDS ? DIGIT_WORDS[bareChucMatch[2]]! : 0;
    if (base !== null && base >= 10) return BigInt(base + extra) * 1_000n;
  }

  // 7. Formatted thousand-grouped VND without currency symbol (e.g. "45.000", "150,000")
  const groupedOnly = folded.match(/(?:^|\s)(\d{1,3}(?:[.,]\d{3})+)(?=$|\s|[,?!])/u);
  if (groupedOnly) return scaleDecimalToVnd(groupedOnly[1]!, 1n);

  // 8. Bare integer >= 1000 not preceded by date markers
  const bareInt = folded.match(/(?:^|\s)(?<!(?:ngay|thang|nam|thu)\s)(\d{4,10})(?=$|\s)/u);
  if (bareInt) {
    const n = BigInt(bareInt[1]!);
    if (n >= 1_000n && n <= 10_000_000_000n) return n;
  }
  return null;
}

function vnTodayDate(clockIso: string): Date {
  const ms = Date.parse(clockIso || '') || Date.now();
  const vnMs = ms + 7 * 3600_000;
  const iso = new Date(vnMs).toISOString().slice(0, 10);
  return new Date(`${iso}T00:00:00Z`);
}

function shiftIsoDate(base: Date, deltaDays: number): string {
  return new Date(base.getTime() + deltaDays * 86_400_000).toISOString().slice(0, 10);
}

export function parseVietnameseRelativeDate(raw: string, clockIso: string): string {
  const base = vnTodayDate(clockIso);
  const f = fold(raw);

  const isoMatch = f.match(/\b(\d{4}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1]!;

  const dmyMatch = f.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?\b/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = dmyMatch[3] ? Number(dmyMatch[3]) : base.getUTCFullYear();
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  if (/\bhom kia\b/.test(f)) return shiftIsoDate(base, -2);
  if (/\b(?:hom qua|toi qua|chieu qua|sang qua|trua qua)\b/.test(f)) return shiftIsoDate(base, -1);

  const lastWeekMatch = f.match(/\b(?:thu\s*([2-7]|hai|ba|tu|nam|sau|bay)|chu nhat|cn)\s+tuan truoc\b/);
  if (lastWeekMatch) {
    const wordToDay: Record<string, number> = { hai: 1, ba: 2, tu: 3, nam: 4, sau: 5, bay: 6 };
    const targetDow =
      lastWeekMatch[1] === undefined
        ? 0
        : wordToDay[lastWeekMatch[1]] ?? (Number(lastWeekMatch[1]) - 1);
    const curDow = base.getUTCDay();
    const daysSinceMonday = curDow === 0 ? 6 : curDow - 1;
    const thisMondayMs = base.getTime() - daysSinceMonday * 86_400_000;
    const offsetFromLastMon = targetDow === 0 ? 6 : targetDow - 1;
    return new Date(thisMondayMs - 7 * 86_400_000 + offsetFromLastMon * 86_400_000).toISOString().slice(0, 10);
  }

  return shiftIsoDate(base, 0);
}

export function splitNaturalRecordClauses(raw: string): string[] {
  const { effectiveText, selfCorrected } = extractSelfCorrectedText(raw);
  if (selfCorrected) return effectiveText ? [effectiveText] : [];
  const protectedDec = effectiveText.replace(/(\d),(\d)/g, '$1__DEC__$2');
  const rawParts = protectedDec.split(/(?:\s*;\s*|\s*,\s+|\s+\bvà\b\s+|\s+\broi\b\s+)/iu);
  const parts = rawParts
    .map((p) => p.replace(/__DEC__/g, ',').trim())
    .filter(Boolean);
  if (parts.length <= 1) return effectiveText ? [effectiveText] : [];
  const allHaveMoney = parts.every((p) => parseVietnameseMoneyVnd(p) !== null);
  return allHaveMoney ? parts : [effectiveText];
}

const QUESTION_BLOCK_RE =
  /(?:bao nhieu|bao nhiu|bnhiu|\b(?:nhiu|may tien|het may|ton may|co on khong|co nen|nen mua|tu van|lap ke hoach|ke hoach|so sanh|so voi|tang hay giam|giam hay tang|lon nhat|cao nhat|nhieu nhat|du bao|chay tui|so du|hien co|tieu duoc hom nay|kha nang chi tra|tai sao|the nao|giai thich|chi bao nhieu|vi uy quyen|sap den han|han muc|mua noi|dang mua|san pham|sua buoc|tim giup)\b|\?\s*$)/u;

// Chữ "nhiêu" (không có dấu huyền — khác "nhiều" trong "mua nhiều đồ 200k") luôn là từ để hỏi ("tiêu nhiêu tiền").
const ACCENTED_HOW_MUCH_RE = /\b(?:nhiêu|mấy\s*tiền|hết\s*mấy|tốn\s*mấy)\b/iu;

// Câu không dấu kiểu "thang nay toi tieu nhieu tien roi" (chưa có số tiền cụ thể) cũng là câu hỏi chi tiêu.
const UNACCENTED_SPEND_QUESTION_RE =
  /\b(?:tieu|chi|xai|ton|het)\s+(?:het\s+)?(?:bao\s*)?(?:nhieu|nhiu|bnhiu|bn|may)\b/u;

const OUT_OF_SCOPE_CREATIVE_RE =
  /\b(?:viet|lam|sang tac|ke|hat|ve|dich)\b.{0,24}\b(?:bai tho|tho|truyen|bai hat|nhac|tieu thuyet|lap trinh|kich ban)\b/i;

const RECORD_SIGNAL_RE =
  /\b(?:ghi|them|nhap|tao giao dich|an |uong|ca phe|cafe|pho|com|bun|mi|hu tieu|banh|tra sua|nhau|mua|do xang|grab|gojek|be\b|taxi|xe om|bat xe|gui xe|shopee|lazada|tiki|dong tien|tra tien|thanh toan|tien dien|tien nuoc|internet|wifi|thue nha|thue tro|kham |nha khoa|benh vien|thuoc|vitamin|xem phim|hoc phi|nhan luong|luong|thuong|ban |thu nhap|khoan thu|chi |tieu |sang nay|trua nay|chieu nay|toi nay|hom qua|hom kia)\b/u;

export function looksLikeNaturalRecordRequest(raw: string): boolean {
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
  if (UNACCENTED_SPEND_QUESTION_RE.test(f) && parseVietnameseMoneyVnd(effectiveText) === null) {
    return false;
  }
  // Tránh nhận nhầm từ đồng âm khi bỏ dấu: "mùa" (≠ mua), "bạn/bàn/bản" (≠ bán), "chỉ/chị" (≠ chi), "an toàn" (≠ ăn).
  const safeLower = effectiveText
    .toLowerCase()
    .replace(/\b(?:mùa|bạn|bàn|bản|chỉ|chị|an\s+toàn)\b/gu, ' ');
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

const INCOME_RE = /\b(?:luong|nhan luong|thuong|thu nhap|khoan thu|tien thu|ban hang|ban do|duoc tang|hoan tien)\b/u;

const CATEGORY_KEYWORDS: ReadonlyArray<[RegExp, string]> = [
  [/\b(?:luong|nhan luong|thuong|thu nhap|khoan thu|tien thu|ban hang)\b/u, 'Thu nhập'],
  [/\b(?:an |uong|pho|com|bun|mi|hu tieu|banh|ca phe|cafe|coffee|tra sua|nhau|quan an|nha hang|highlands|phuc long|starbucks|lotte|kfc|jollibee|fujimart|sieu thi|winmart|coopmart|bach hoa xanh)\b/u, 'Ăn uống'],
  [/\b(?:xang|do xang|grab|be\b|gojek|taxi|xe om|gui xe|ve xe|tau|may bay|xanh sm|di lai|sua xe)\b/u, 'Đi lại'],
  [/\b(?:dien|nuoc|internet|wifi|tien mang|evn|vnpt|fpt|viettel|hoa don|cuoc|nap the|thue nha|thue tro|tien phong)\b/u, 'Hóa đơn'],
  [/\b(?:nha o|chung cu)\b/u, 'Nhà ở'],
  [/\b(?:thuoc|kham\b|kham benh|kham rang|bac si|benh vien|nha khoa|suc khoe|vitamin|gym)\b/u, 'Sức khỏe'],
  [/\b(?:hoc phi|sach|khoa hoc|giao duc|thi)\b/u, 'Giáo dục'],
  [/\b(?:xem phim|cgv|netflix|spotify|game|giai tri|du lich|karaoke)\b/u, 'Giải trí'],
  [/\b(?:mua|ao|quan|giay|tai nghe|laptop|dien thoai|shopee|lazada|tiki|mua sam)\b/u, 'Mua sắm'],
];

const HISTORY_STOPWORDS = new Set([
  'sang', 'trua', 'chieu', 'ngay', 'tuan', 'thang', 'truoc', 'tien', 'khoan', 'thanh', 'toan',
  'giao', 'dich', 'khong', 'phai', 'muoi', 'tram', 'nghin', 'ngan', 'trieu', 'canh', 'dong', 'chuc', 'ruoi', 'cung', 'viec', 'hang',
]);

function resolveCategoryChain(
  clause: string,
  kind: 'income' | 'expense',
  factsPayload: any,
  merchantAliases: Array<{ rawPattern: string; canonicalName?: string; defaultCategory?: string }>,
): string | null {
  const f = fold(clause);
  // 1. User learned rules
  for (const rule of merchantAliases) {
    if (!rule.defaultCategory) continue;
    const pat = fold(rule.rawPattern || '');
    const can = fold(rule.canonicalName || '');
    if ((pat && f.includes(pat)) || (can && f.includes(can))) return rule.defaultCategory;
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

export function computeSpendableCashVnd(factsPayload: any): bigint {
  const accounts: any[] = Array.isArray(factsPayload?.accounts) ? factsPayload.accounts : [];
  const spendableIds = new Set(
    accounts
      .filter((a) => !(a?.payload?.archived ?? a?.archived) && ['cash', 'bank', 'wallet'].includes(String(a?.payload?.kind ?? a?.kind ?? 'bank')))
      .map((a) => String(a.id)),
  );
  let total = 0n;
  for (const a of accounts) {
    if (!spendableIds.has(String(a.id))) continue;
    const ob = a?.payload?.opening?.value ?? a?.payload?.openingBalance?.value ?? a?.openingBalance ?? '0';
    total += BigInt(String(ob).replace(/[^\d-]/g, '') || '0');
  }
  for (const raw of Array.isArray(factsPayload?.events) ? factsPayload.events : []) {
    const p = raw?.payload ?? raw;
    if (!p || p.posting !== 'posted' || p.kind === 'opening' || p.reversalOf) continue;
    const val = BigInt(String(p.amount?.value ?? p.amount ?? '0').replace(/[^\d-]/g, '') || '0');
    if (p.kind === 'income' || p.kind === 'refund') {
      if (spendableIds.has(String(p.accountId))) total += val;
    } else if (p.kind === 'expense') {
      if (spendableIds.has(String(p.accountId))) total -= val;
    } else if (p.kind === 'transfer') {
      if (spendableIds.has(String(p.accountId))) total -= val;
      if (spendableIds.has(String(p.toAccountId))) total += val;
    }
  }
  return total;
}

export type NaturalRecordParseResult =
  | { kind: 'need_input'; needInput: NeedInputResult; quickChoices: string[] }
  | { kind: 'proposals'; proposals: ToolCallProposal[]; totalVnd: bigint; selfCorrected: boolean };

export function parseNaturalRecordUtterance(input: {
  text: string;
  clockIso: string;
  factsPayload: any;
  merchantAliases?: Array<{ rawPattern: string; canonicalName?: string; defaultCategory?: string }>;
  workspaceVersion: number;
}): NaturalRecordParseResult | null {
  if (!looksLikeNaturalRecordRequest(input.text)) return null;
  const correction = extractSelfCorrectedText(input.text);
  const clauses = splitNaturalRecordClauses(input.text);
  if (!clauses.length) return null;

  const currentCash = computeSpendableCashVnd(input.factsPayload);
  let runningCash = currentCash;
  const proposals: ToolCallProposal[] = [];

  for (let idx = 0; idx < clauses.length; idx++) {
    const clause = clauses[idx]!;
    const amount = parseVietnameseMoneyVnd(clause);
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

    const kind: 'income' | 'expense' = INCOME_RE.test(fold(clause)) ? 'income' : 'expense';
    const category = resolveCategoryChain(clause, kind, input.factsPayload, input.merchantAliases ?? []);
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

    const accRes = resolveAccountChain(clause, category, input.factsPayload);
    if (accRes.needAccountChoice || !accRes.account) {
      return {
        kind: 'need_input',
        needInput: {
          code: 'NEED_INPUT',
          missingFields: ['accountId'],
          prompt: `Bạn chi khoản ${fmtVnd(amount)} (${category}) từ tài khoản nào?`,
        },
        quickChoices: accRes.quickChoices,
      };
    }

    const accName = String(accRes.account?.payload?.name ?? accRes.account?.name ?? 'Tài khoản chính');
    const date = parseVietnameseRelativeDate(clause, input.clockIso);
    const nextCash = kind === 'income' ? runningCash + amount : runningCash - amount;
    const desc = clause.replace(/^(?:ghi|thêm|nhập)\s+/iu, '').trim().slice(0, 200) || category;
    const checks = detectDuplicateAndAnomaly({ factsPayload: input.factsPayload, accountId: accRes.account.id, amountVnd: amount, date, category, description: desc, kind });
    const provenance = buildSourceProvenance({ source: 'chat', selfCorrected: correction.selfCorrected });

    proposals.push({
      id: `nat-${Date.now()}-${idx}`,
      name: 'add_transaction',
      title: `Xem trước ${kind === 'income' ? 'Thu nhập' : 'Chi tiêu'}: ${fmtVnd(amount)}`,
      summary: `"${desc}" · ${category} · ${accName} · ${date}`,
      requiresConfirmation: true,
      args: {
        accountId: accRes.account.id,
        kind,
        amountVnd: Number(amount),
        category,
        description: desc,
        date,
        source: provenance.source,
        fieldConfidence: provenance.fieldConfidence,
        expectedWorkspaceVersion: input.workspaceVersion,
        expectedCashVnd: String(runningCash),
        expiresAt: new Date(Date.now() + 24 * 3600_000).toISOString(),
      },
      impactPreview: [
        { label: 'Số tiền', value: fmtVnd(amount), tone: kind === 'income' ? 'positive' : 'warning' },
        { label: 'Danh mục', value: category, tone: 'info' },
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
  const currentCash = String(computeSpendableCashVnd(factsPayload));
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
