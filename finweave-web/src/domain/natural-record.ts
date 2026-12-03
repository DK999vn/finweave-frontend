import type { Store } from './model';
import { periodPreset, snapshot } from './selectors';
import type { AiAgentResponse, ToolCallProposal } from '../services/ai-agent';
import { detectStoreDuplicateAndAnomaly } from './record-checks';
import { isUnclearOrGibberishInput } from './ai-smalltalk';

const fold = (s: string): string =>
  s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

const fmtVnd = (n: bigint | number): string =>
  `${new Intl.NumberFormat('vi-VN').format(typeof n === 'bigint' ? n : Math.round(n))} ₫`;

const DIGIT_WORDS: Record<string, number> = {
  khong: 0, linh: 0, le: 0, mot: 1, muoi: 10, hai: 2, ba: 3, bon: 4, tu: 4, nam: 5, lam: 5, sau: 6, bay: 7, tam: 8, chin: 9,
};
const W = '(?:khong|linh|le|mot|hai|ba|bon|tu|nam|lam|sau|bay|tam|chin|muoi|tram|chuc|ruoi)';
const CORR_RE = /(?:^|[\s,….\-;!?]+)(a khong|y lon|nham|khoan da|khoan|sua lai|doi thanh|thoi bo)(?:[\s,:.\-…!]+|$)/iu;

export function extractSelfCorrectedText(raw: string): { effectiveText: string; selfCorrected: boolean } {
  const clean = String(raw ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  const folded = fold(clean);
  const reG = new RegExp(CORR_RE.source, 'giu');
  let last: RegExpExecArray | null = null;
  let m: RegExpExecArray | null;
  while ((m = reG.exec(folded)) !== null) last = m;
  if (!last) return { effectiveText: clean, selfCorrected: false };
  const beforeRaw = clean.slice(0, last.index).trim();
  const afterRaw = clean.slice(last.index + last[0].length).replace(/^[,.;:\-…!\s]+/, '').trim();
  if (!afterRaw) return { effectiveText: clean, selfCorrected: false };
  const tp = `[\\s,….;:\\-!?]*$`;
  const stripTail = new RegExp(`\\s+(?:nua\\s+)?(?:${W}+\\s+)*(?:ty|ti|trieu|cu|chai|lit|xi|nghin|ngan|canh)(?:\\s+(?:ruoi|${W}+)){0,2}${tp}`, 'iu');
  const bf = fold(beforeRaw);
  const tailM = stripTail.exec(bf)
    ?? new RegExp(`\\s+(?:${W}+\\s+)?tram\\s+(?:mot|ruoi|${W}+)${tp}`, 'iu').exec(bf)
    ?? new RegExp(`\\s+${W}+\\s+chuc(?:\\s+${W}+)?${tp}`, 'iu').exec(bf)
    ?? new RegExp(`\\s+\\d+(?:[.,]\\d+)*\\s*(?:ty|ti|trieu|tr|cu|chai|lit|xi|nghin|ngan|canh|k|dong|vnd|₫|d)?(?:\\s+(?:ruoi|\\d{1,2}))?${tp}`, 'iu').exec(bf);
  const kept = tailM && tailM.index !== undefined ? beforeRaw.slice(0, tailM.index).trim() : beforeRaw.replace(/[\s,….\-;!?]+$/, '').trim();
  return { effectiveText: kept ? `${kept} ${afterRaw}` : afterRaw, selfCorrected: true };
}

function wordUnder1000(p: string): number | null {
  const words = p.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  if (words.length === 1) return words[0] === 'tram' ? 100 : words[0]! in DIGIT_WORDS ? DIGIT_WORDS[words[0]!]! : null;
  let total = 0, i = 0;
  if (words[0] === 'tram') { total = 100; i = 1; }
  else if (words[1] === 'tram' && words[0]! in DIGIT_WORDS) { total = DIGIT_WORDS[words[0]!]! * 100; i = 2; }
  if (i >= words.length) return total > 0 ? total : null;
  const r = words.slice(i);
  if (r.length === 1) {
    if (r[0] === 'ruoi' && total > 0) return total + 50;
    if (r[0]! in DIGIT_WORDS) return total + (total >= 100 ? DIGIT_WORDS[r[0]!]! * 10 : DIGIT_WORDS[r[0]!]!);
    return null;
  }
  if (r[0] === 'muoi' && r.length === 2 && r[1]! in DIGIT_WORDS) return total + 10 + DIGIT_WORDS[r[1]!]!;
  if (r[1] === 'muoi' && r[0]! in DIGIT_WORDS) return total + DIGIT_WORDS[r[0]!]! * 10 + (r[2] && r[2]! in DIGIT_WORDS ? DIGIT_WORDS[r[2]!]! : 0);
  if (r[1] === 'chuc' && r[0]! in DIGIT_WORDS && total === 0) return DIGIT_WORDS[r[0]!]! * 10;
  if ((r[0] === 'linh' || r[0] === 'le') && r[1]! in DIGIT_WORDS) return total + DIGIT_WORDS[r[1]!]!;
  if (r.length === 2 && r[0]! in DIGIT_WORDS && r[1]! in DIGIT_WORDS) return total + DIGIT_WORDS[r[0]!]! * 10 + DIGIT_WORDS[r[1]!]!;
  return null;
}

export function parseVietnameseMoneyVnd(raw: string): bigint | null {
  const { effectiveText } = extractSelfCorrectedText(raw);
  const f = fold(effectiveText);
  if (!f) return null;

  const compact = f.match(/(\d+)\s*(ty|ti|trieu|tr|cu|chai|lit|xi)\s*(ruoi|\d{1,2})\b/u);
  if (compact) {
    const unit = compact[2]!;
    const fac = unit === 'ty' || unit === 'ti' ? 1_000_000_000n : unit === 'lit' || unit === 'xi' ? 100_000n : 1_000_000n;
    if (compact[3] === 'ruoi') return BigInt(compact[1]!) * fac + fac / 2n;
    return BigInt(compact[1]!) * fac + (BigInt(compact[3]!) * fac) / 10n ** BigInt(compact[3]!.length);
  }
  const du = [...f.matchAll(/((?:\d{1,3}(?:[.,]\d{3})+)|(?:\d+(?:[.,]\d+)?))\s*(ty|ti|trieu|tr|cu|chai|lit|xi|nghin|ngan|canh|k|dong|vnd|₫|d)(?=$|[\s,.?!;])/giu)].at(-1);
  if (du) {
    const grouped = /^\d{1,3}(?:[.,]\d{3})+$/.test(du[1]!);
    const norm = grouped ? du[1]!.replace(/[.,]/g, '') : du[1]!.replace(',', '.');
    const [wh, fr = ''] = norm.split('.');
    const u = du[2]!;
    const fac = u === 'ty' || u === 'ti' ? 1_000_000_000n : u === 'trieu' || u === 'tr' || u === 'cu' || u === 'chai' ? 1_000_000n : u === 'lit' || u === 'xi' ? 100_000n : u === 'nghin' || u === 'ngan' || u === 'canh' || u === 'k' ? 1_000n : 1n;
    const denom = 10n ** BigInt(fr.length);
    return (BigInt(wh + fr) * fac + denom / 2n) / denom;
  }
  const half = f.match(/\bnua\s+(ty|ti|trieu|cu|chai|lit|xi)\b/u);
  if (half) return half[1] === 'ty' || half[1] === 'ti' ? 500_000_000n : half[1] === 'lit' || half[1] === 'xi' ? 50_000n : 500_000n;

  const wb = new RegExp(`\\b((?:${W}\\s+)*${W})\\s+(ty|ti|trieu|cu|chai|lit|xi)(?:\\s+(ruoi|(?:${W}\\s+){0,2}${W}))?\\b`, 'iu').exec(f);
  if (wb) {
    const mv = wordUnder1000(wb[1]!);
    if (mv) {
      const u = wb[2]!;
      const fac = u === 'ty' || u === 'ti' ? 1_000_000_000n : u === 'lit' || u === 'xi' ? 100_000n : 1_000_000n;
      let total = BigInt(mv) * fac;
      if (wb[3] === 'ruoi') total += fac / 2n;
      else if (wb[3]) {
        const tv = wordUnder1000(wb[3]);
        if (tv && tv < 10) total += (BigInt(tv) * fac) / 10n;
        else if (tv) total += (BigInt(tv) * fac) / 100n;
      }
      return total;
    }
  }
  const wk = new RegExp(`\\b((?:${W}\\s+){0,4}${W})\\s+(nghin|ngan|canh|k)\\b`, 'iu').exec(f);
  if (wk) { const v = wordUnder1000(wk[1]!); if (v) return BigInt(v) * 1_000n; }
  const bt = new RegExp(`\\b((?:(?:${W})\\s+)?tram\\s+(?:mot|ruoi|${W}))\\b`, 'iu').exec(f);
  if (bt) { const v = wordUnder1000(bt[1]!); if (v && v >= 100) return BigInt(v) * 1_000n; }
  const bc = new RegExp(`\\b(${W}\\s+chuc)(?:\\s+(${W}))?\\b`, 'iu').exec(f);
  if (bc) { const v = wordUnder1000(bc[1]!); const e = bc[2] && bc[2] in DIGIT_WORDS ? DIGIT_WORDS[bc[2]]! : 0; if (v && v >= 10) return BigInt(v + e) * 1_000n; }
  return null;
}

const Q_BLOCK =
  /(?:bao nhieu|bao nhiu|bnhiu|\b(?:nhiu|may tien|het may|ton may|co on khong|co nen|nen mua|tu van|lap ke hoach|ke hoach|so sanh|du bao|chay tui|so du|hien co|tieu duoc hom nay|chi bao nhieu|vi uy quyen|sap den han|han muc|mua noi|dang mua|san pham|sua buoc|tim giup)\b|\?\s*$)/u;
const ACCENTED_HOW_MUCH_RE = /\b(?:nhiêu|mấy\s*tiền|hết\s*mấy|tốn\s*mấy)\b/iu;
const UNACCENTED_SPEND_Q_RE = /\b(?:tieu|chi|xai|ton|het)\s+(?:het\s+)?(?:bao\s*)?(?:nhieu|nhiu|bnhiu|bn|may)\b/u;
const REC_SIGNAL = /\b(?:ghi|them|nhap|tao giao dich|an |uong|ca phe|cafe|pho|com|bun|mi|hu tieu|banh|tra sua|nhau|mua|do xang|grab|gojek|be\b|taxi|xe om|bat xe|gui xe|dong tien|tra tien|thanh toan|thue nha|thue tro|kham |nha khoa|benh vien|thuoc|nhan luong|luong|thuong|chi |tieu |sang nay|trua nay|chieu nay|toi nay|hom qua|hom kia)\b/u;

export function tryBuildMockNaturalRecordResponse(question: string, store: Store, clockIso: string): AiAgentResponse | null {
  const { effectiveText } = extractSelfCorrectedText(question);
  const f = fold(effectiveText);
  if (
    !f ||
    Q_BLOCK.test(f) ||
    ACCENTED_HOW_MUCH_RE.test(effectiveText) ||
    isUnclearOrGibberishInput(effectiveText) ||
    (UNACCENTED_SPEND_Q_RE.test(f) && parseVietnameseMoneyVnd(effectiveText) === null) ||
    /^(?:xoa|huy|bo|hoan\s*tac|dao\s*but\s*toan|sua|doi|cap\s*nhat|chinh\s*sua|delete|remove|undo|revert)\b|\b(?:xoa|huy|hoan\s*tac)\s+(?:giao\s*dich|khoan|but\s*toan)\b/.test(
      f,
    ) ||
    /\bchuyen\b.*\btu\b.*\b(?:sang|toi|den|vao)\b/.test(f) ||
    !REC_SIGNAL.test(f)
  ) {
    return null;
  }

  const amount = parseVietnameseMoneyVnd(question);
  const turnId = `turn-${Date.now()}`;
  if (!amount || amount <= 0n) {
    return {
      mode: 'react_agent',
      turnId,
      conclusion: 'Cần bổ sung số tiền.',
      narrative: `Bạn muốn ghi số tiền bao nhiêu đồng cho khoản "${effectiveText}"?`,
      model: 'rule-parser-v1',
      piiRedaction: { redactedCount: 0, redactedTypes: [] },
      outputVerified: true,
      toolsUsed: ['natural_record_parser'],
      toolCalls: [],
      suggestedFollowUps: [],
    };
  }

  const kind = /\b(?:luong|nhan luong|thuong|thu nhap)\b/u.test(f) ? 'income' : 'expense';
  const category = kind === 'income' ? 'Thu nhập' : /\b(?:an|uong|pho|com|ca phe|cafe|tra sua)\b/u.test(f) ? 'Ăn uống' : /\b(?:xang|grab|taxi|gui xe)\b/u.test(f) ? 'Đi lại' : 'Mua sắm';
  const accounts = store.accounts.filter((a) => !a.archived);
  const acc = accounts[0];
  const snap = snapshot(store, periodPreset('month', store));
  const curCash = BigInt(snap.cash || '0');
  const nextCash = kind === 'income' ? curCash + amount : curCash - amount;
  const date = /\bhom qua\b/.test(f)
    ? new Date(Date.parse(clockIso) - 86_400_000).toISOString().slice(0, 10)
    : clockIso.slice(0, 10);
  const checks = detectStoreDuplicateAndAnomaly(store, { accountId: acc?.id ?? 'bank', amountVnd: amount, date, category, description: effectiveText.slice(0, 200), kind });

  const proposal: ToolCallProposal = {
    id: `nat-mock-${Date.now()}`,
    name: 'add_transaction',
    title: `Xem trước ${kind === 'income' ? 'Thu nhập' : 'Chi tiêu'}: ${fmtVnd(amount)}`,
    summary: `"${effectiveText}" · ${category} · ${acc?.name ?? 'Tài khoản'} · ${date}`,
    requiresConfirmation: true,
    args: {
      accountId: acc?.id ?? 'bank',
      kind,
      amountVnd: Number(amount),
      category,
      description: effectiveText.slice(0, 200),
      date,
      source: 'chat',
    },
    impactPreview: [
      { label: 'Số tiền', value: fmtVnd(amount), tone: kind === 'income' ? 'positive' : 'warning' },
      { label: 'Danh mục', value: category, tone: 'info' },
      { label: 'Tài khoản', value: acc?.name ?? 'Tài khoản chính', tone: 'info' },
      { label: 'Tiền hiện có', value: `${fmtVnd(curCash)} → ${fmtVnd(nextCash)}`, tone: 'info' },
      ...(checks.duplicateWarning ? [{ label: 'Cảnh báo trùng', value: checks.duplicateWarning, tone: 'warning' as const }] : []),
      ...(checks.anomalyWarning ? [{ label: 'Số tiền bất thường', value: checks.anomalyWarning, tone: 'warning' as const }] : []),
    ],
  };

  return {
    mode: 'tool_proposal',
    turnId,
    conclusion: 'Đã dựng bản xem trước (chưa ghi vào sổ).',
    narrative: `Mình hiểu khoản ${fmtVnd(amount)} (${category}). Kiểm tra và bấm xác nhận để ghi vào sổ nhé.`,
    model: 'rule-parser-v1',
    piiRedaction: { redactedCount: 0, redactedTypes: [] },
    outputVerified: true,
    toolsUsed: ['natural_record_parser'],
    toolCalls: [proposal],
    suggestedFollowUps: [],
  };
}
