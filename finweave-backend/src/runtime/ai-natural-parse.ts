const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

const DIGIT_WORDS: Record<string, number> = {
  khong: 0, linh: 0, le: 0,
  mot: 1, muoi: 10,
  hai: 2, ba: 3, bon: 4, tu: 4,
  nam: 5, lam: 5,
  sau: 6, bay: 7,
  tam: 8, chin: 9,
};

const WORD_NUM_TOKEN = '(?:khong|linh|le|mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin|muoi|tram|chuc|ruoi)';
const CORRECTION_RE = /(?:^|[\s,….\-;!?]+)(a khong phai|a khong|a nham|y lon|nham|khoan da|khoan|sua lai|doi thanh|thoi bo|khong phai\b[^,.\n]{0,30}\bma la)(?:[\s,:.\-…!]+|$)/iu;
const TRAILING_NEGATION_RE = /(?:^|[\s,])(?:chu\s+(?:khong|ko|k)\s+phai|(?<!\ba\s)(?:khong|ko|k)\s+phai|thay\s+vi)\b/iu;

export interface SelfCorrectionResult {
  effectiveText: string;
  selfCorrected: boolean;
  discardedSegment?: string;
}

export function isPriorTransactionCorrectionRequest(raw: string): boolean {
  const f = fold(String(raw ?? '').normalize('NFC').replace(/\s+/g, ' ').trim());
  if (!f) return false;
  const hasRefToPrior = /\b(?:luc\s+nay|hoi\s+nay|vua\s+roi|vua\s+ghi|moi\s+ghi|vua\s+nhap|moi\s+nhap|truoc\s+do|khoan\s+truoc|giao\s+dich\s+truoc)\b/.test(f);
  const hasCorrectionCue = /\b(?:nham|lon|sua|doi|sai|chu\s+(?:khong|ko|k)\s+phai|(?:khong|ko|k)\s+phai|thay\s+vi|phai\s+la)\b/.test(f);
  return hasRefToPrior && hasCorrectionCue;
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
  const rawClean = String(raw ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!rawClean) return { effectiveText: '', selfCorrected: false };

  let clean = rawClean;
  let strippedNegation = false;
  const negMatch = TRAILING_NEGATION_RE.exec(fold(clean));
  if (negMatch && negMatch.index !== undefined) {
    const beforeNeg = clean.slice(0, negMatch.index).trim();
    const afterNeg = fold(clean.slice(negMatch.index + negMatch[0].length));
    if (beforeNeg && !/\bma\s+la\b/.test(afterNeg) && (/\d/.test(beforeNeg) || new RegExp(`\\b${WORD_NUM_TOKEN}\\b`, 'i').test(fold(beforeNeg)))) {
      clean = beforeNeg.replace(/[,.;:\-…!\s]+$/, '').trim();
      strippedNegation = true;
    }
  }

  const folded = fold(clean);
  const reGlobal = new RegExp(CORRECTION_RE.source, 'giu');
  let lastMatch: RegExpExecArray | null = null;
  let m: RegExpExecArray | null;
  while ((m = reGlobal.exec(folded)) !== null) {
    lastMatch = m;
  }
  if (!lastMatch) return { effectiveText: clean, selfCorrected: strippedNegation };

  const cutAt = lastMatch.index;
  const afterStart = lastMatch.index + lastMatch[0].length;
  const beforeRaw = clean.slice(0, cutAt).trim();
  const afterRaw = clean.slice(afterStart).replace(/^[,.;:\-…!\s]+/, '').trim();
  if (!afterRaw) return { effectiveText: clean, selfCorrected: strippedNegation };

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

export function parseVietnameseRelativeDate(raw: string, clockIso: string): string | null {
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

  const ngayMatch = f.match(/\bngay\s+(\d{1,2})(?:\s+thang\s+(\d{1,2})(?:\s+nam\s+(\d{4}))?)?\b/);
  if (ngayMatch) {
    const d = Number(ngayMatch[1]);
    const hasMonth = Boolean(ngayMatch[2]);
    let m = hasMonth ? Number(ngayMatch[2]) : base.getUTCMonth() + 1;
    let y = ngayMatch[3] ? Number(ngayMatch[3]) : base.getUTCFullYear();
    if (d >= 1 && d <= 31 && m >= 1 && m <= 12) {
      if (!hasMonth && d > base.getUTCDate()) {
        m -= 1;
        if (m === 0) {
          m = 12;
          y -= 1;
        }
      }
      return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  if (/\bhom kia\b/.test(f)) return shiftIsoDate(base, -2);
  if (/\b(?:hom qua|toi qua|chieu qua|sang qua|trua qua)\b/.test(f)) return shiftIsoDate(base, -1);

  const nDaysAgo = f.match(/\b(\d+)\s+ngay\s+truoc\b/);
  if (nDaysAgo) {
    const n = Number(nDaysAgo[1]);
    if (n >= 1 && n <= 365) return shiftIsoDate(base, -n);
  }

  const wordToDay: Record<string, number> = { hai: 1, ba: 2, tu: 3, nam: 4, sau: 5, bay: 6 };
  const lastWeekMatch = f.match(/\b(?:thu\s*([2-7]|hai|ba|tu|nam|sau|bay)|chu nhat|cn)\s+tuan truoc\b/);
  if (lastWeekMatch) {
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

  const recentDowMatch = f.match(/\b(?:thu\s*([2-7]|hai|ba|tu|nam|sau|bay)|chu nhat|cn)\s+(?:vua\s+roi|vua\s+qua|vua\s+nay|hom\s+truoc|moi\s+day)\b/);
  if (recentDowMatch) {
    const targetDow =
      recentDowMatch[1] === undefined
        ? 0
        : wordToDay[recentDowMatch[1]] ?? (Number(recentDowMatch[1]) - 1);
    const curDow = base.getUTCDay();
    const diff = (curDow - targetDow + 7) % 7 || 7;
    return shiftIsoDate(base, -diff);
  }

  // Ngày quá khứ mơ hồ -> trả null để hỏi lại người dùng thay vì lặng lẽ ghi hôm nay.
  if (/\b(?:hom\s+truoc|bua\s+truoc|hom\s+bua|may\s+hom\s+truoc|vai\s+hom\s+truoc|hoi\s+truoc|tuan\s+truoc|thang\s+truoc)\b/.test(f)) {
    return null;
  }

  return shiftIsoDate(base, 0);
}

export function splitNaturalRecordClauses(raw: string): string[] {
  const { effectiveText, selfCorrected } = extractSelfCorrectedText(raw);
  if (selfCorrected) return effectiveText ? [effectiveText] : [];
  const protectedDec = effectiveText.replace(/(\d),(\d)/g, '$1__DEC__$2');
  const rawParts = protectedDec.split(
    /(?:\s*;\s*|\s*,\s*(?:(?:thêm|them|còn|con|với|voi|và|va|rồi|roi|cộng|cong)\s+)?|\s+(?:và|va|với|voi|rồi|roi|cộng|cong|thêm|them|còn|con)\s+)/iu,
  );
  const parts = rawParts
    .map((p) => p.replace(/__DEC__/g, ',').trim())
    .filter(Boolean);
  if (parts.length <= 1) return effectiveText ? [effectiveText] : [];
  const allHaveMoney = parts.every((p) => parseVietnameseMoneyVnd(p) !== null);
  return allHaveMoney ? parts : [effectiveText];
}
