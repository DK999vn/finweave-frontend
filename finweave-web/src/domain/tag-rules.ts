import { readCsrfCookie } from '../services/csrf';
export interface TagRule {
  id: string;
  pattern: string;
  matchField: 'counterparty' | 'description';
  category: string;
  customTag: string;
  kind?: 'income' | 'expense' | 'any';
  autoConfirm: boolean;
  hits: number;
  updatedAt: string;
}

const STORAGE_KEY = 'finweave.tagRules.v2';

export const foldText = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

export const EXPENSE_CATEGORY_OPTIONS = [
  'Ăn uống',
  'Cà phê',
  'Đi lại',
  'Nhà ở',
  'Hóa đơn',
  'Mua sắm',
  'Sức khỏe',
  'Giải trí',
  'Giáo dục',
  'Dịch vụ số',
  'Gia đình & Bạn bè',
  'Phí',
  'Khác',
] as const;

export const INCOME_CATEGORY_OPTIONS = ['Thu nhập', 'Lương', 'Thưởng', 'Kinh doanh', 'Lãi đầu tư', 'Khác'] as const;

/** Danh mục đúng với loại giao dịch; giữ thêm danh mục đang có của giao dịch để không tự đổi khi mở ra sửa. */
export const categoriesFor = (kind: string, current?: string): string[] => [
  ...new Set([...(kind === 'income' ? INCOME_CATEGORY_OPTIONS : kind === 'investment' ? ['Đầu tư'] : EXPENSE_CATEGORY_OPTIONS), ...(current ? [current] : []), 'Chưa phân loại']),
];

export const CATEGORY_OPTIONS = [
  ...EXPENSE_CATEGORY_OPTIONS,
  'Thu nhập',
  'Đầu tư',
  'Chưa phân loại',
] as const;

export const DEFAULT_TAG_RULES: TagRule[] = [
  {
    id: 'RULE-FRIEND-1',
    pattern: 'BAN MAU MOT',
    matchField: 'counterparty',
    category: 'Ăn uống',
    customTag: 'Bạn bè · Cafe/Cơm',
    kind: 'expense',
    autoConfirm: true,
    hits: 3,
    updatedAt: '2026-11-14T10:00:00+07:00',
  },
  {
    id: 'RULE-SENDER',
    pattern: 'NGUOI GUI MAU',
    matchField: 'counterparty',
    category: 'Thu nhập',
    customTag: 'Thu chuyển khoản',
    kind: 'income',
    autoConfirm: true,
    hits: 2,
    updatedAt: '2026-11-14T10:00:00+07:00',
  },
  {
    id: 'RULE-TELCO',
    pattern: 'NAP TIEN DIEN THOAI',
    matchField: 'description',
    category: 'Phí',
    customTag: 'Viễn thông 4G',
    kind: 'expense',
    autoConfirm: true,
    hits: 4,
    updatedAt: '2026-11-14T10:00:00+07:00',
  },
  {
    id: 'RULE-FRIEND-2',
    pattern: 'BAN MAU HAI',
    matchField: 'counterparty',
    category: 'Mua sắm',
    customTag: 'Mua đồ qua bạn',
    kind: 'expense',
    autoConfirm: false,
    hits: 1,
    updatedAt: '2026-11-14T10:00:00+07:00',
  },
  {
    id: 'RULE-EATERY',
    pattern: 'HO KINH DOANH DICH VU MAU',
    matchField: 'counterparty',
    category: 'Ăn uống',
    customTag: 'Quán quen',
    kind: 'expense',
    autoConfirm: true,
    hits: 2,
    updatedAt: '2026-11-13T10:00:00+07:00',
  },
  {
    id: 'RULE-APPLE',
    pattern: 'APPLE SERVICES',
    matchField: 'description',
    category: 'Dịch vụ số',
    customTag: 'Apple iCloud / AppStore',
    kind: 'expense',
    autoConfirm: true,
    hits: 5,
    updatedAt: '2026-10-20T10:00:00+07:00',
  },
  {
    id: 'RULE-FRIEND-5',
    pattern: 'BAN MAU NAM',
    matchField: 'counterparty',
    category: 'Gia đình & Bạn bè',
    customTag: 'Bạn thân',
    kind: 'any',
    autoConfirm: false,
    hits: 2,
    updatedAt: '2026-10-22T10:00:00+07:00',
  },
  {
    id: 'RULE-FUJIMART',
    pattern: 'FUJIMART',
    matchField: 'description',
    category: 'Ăn uống',
    customTag: 'Siêu thị FujiMart',
    kind: 'expense',
    autoConfirm: true,
    hits: 3,
    updatedAt: '2026-11-21T10:00:00+07:00',
  },
  {
    id: 'RULE-GOOGLE-ONE',
    pattern: 'GOOGLE ONE',
    matchField: 'description',
    category: 'Dịch vụ số',
    customTag: 'Google One Storage',
    kind: 'expense',
    autoConfirm: true,
    hits: 2,
    updatedAt: '2026-11-19T10:00:00+07:00',
  },
  {
    id: 'RULE-TRITUE',
    pattern: 'TRI TUE',
    matchField: 'description',
    category: 'Mua sắm',
    customTag: 'Nhà sách Trí Tuệ',
    kind: 'expense',
    autoConfirm: true,
    hits: 1,
    updatedAt: '2026-11-20T10:00:00+07:00',
  },
];

/**
 * Extracts likely counterparty name or merchant keyword from bank/e-wallet OCR text
 * so users can bind one-click auto-tagging rules (e.g. BAN MAU MOT).
 */
export function extractCounterparty(description: string): string {
  const withoutTag = description.replace(/^\[#[^\]]+\]\s*/g, '');
  const headerRaw = withoutTag.split(/[·•]/)[0] ?? '';
  const headerClean = headerRaw
    .replace(/[„"'`]+/g, ' ')
    .replace(/\s*\([^)]*\)\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  const clean = withoutTag
    .replace(/[„"'`•·]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';

  const upperFold = foldText(clean).toUpperCase();

  // Known telecom/service phrases
  if (upperFold.includes('APPLE SERVICES')) return 'APPLE SERVICES';
  if (upperFold.includes('NAP TIEN DIEN THOAI')) return 'NAP TIEN DIEN THOAI';

  // Retail receipt header (before "· N món" or payment suffix), plus known Vietnamese retail chains
  const RETAIL_BRANDS: ReadonlyArray<readonly [RegExp, string]> = [
    [/\b(?:fuji\s*mart|sieu\s*thi\s*fuji\s*mart)\b/, 'FUJIMART'],
    [/\bwinmart\b/, 'WINMART'],
    [/\b(?:coopmart|co\.?opmart)\b/, 'CO.OPMART'],
    [/\baeon\b/, 'AEON'],
    [/\blotte\s*mart\b/, 'LOTTE MART'],
    [/\bbach\s*hoa\s*xanh\b/, 'BACH HOA XANH'],
    [/\bcircle\s*k\b/, 'CIRCLE K'],
    [/\bgs25\b/, 'GS25'],
    [/\b7-?eleven\b/, '7-ELEVEN'],
    [/\bpharmacity\b/, 'PHARMACITY'],
    [/\blong\s*chau\b/, 'LONG CHAU'],
    [/\bhighlands\b/, 'HIGHLANDS COFFEE'],
    [/\bphuc\s*long\b/, 'PHUC LONG'],
  ];
  const headerFold = foldText(headerClean);
  for (const [pat, label] of RETAIL_BRANDS) {
    if (pat.test(headerFold)) return label;
  }
  if (/·\s*\d+\s*m[oó]n\b/i.test(withoutTag) && headerClean.length >= 3) {
    return foldText(headerClean).toUpperCase().replace(/^SIEU THI\s+/, '').slice(0, 48);
  }

  // TPBank pattern: "Toi: BAN MAU MOT chuyen tien QR"
  const tpMatch = clean.match(
    /(?:T[ớo]i|Toi|Den|Đến)\s*:\s*(.+?)(?:\s+(?:chuyen\s*tien|chuyển\s*tiền|thanh\s*toan|thanh\s*toán|QR\b)|\s+[A-Z][a-z]+\s+[A-Z][a-z]+\s+[A-Z][a-z]+|$)/i,
  );
  if (tpMatch) {
    const candidate = foldText(tpMatch[1]).toUpperCase().trim();
    if (candidate.length >= 4) return candidate.slice(0, 64);
  }

  // ZaloPay pattern: "Nhan tien tu BAN MAU NAM" / "Chuyen tien/thanh toan den BAN MAU NAM"
  const zpMatch = clean.match(
    /(?:Nhận tiền từ|Nhan tien tu|thanh toán đến|thanh toan den|tới|đến)\s+([A-ZĐÀ-Ỹ0-9][A-ZĐÀ-Ỹa-zđà-ỹ0-9\s.&-]{2,64})/i,
  );
  if (zpMatch) {
    const trimmed = foldText(zpMatch[1])
      .toUpperCase()
      .replace(/\s+(?:CHUYEN TIEN|THANH TOAN|DON HANG).*$/, '')
      .trim();
    if (trimmed.length >= 3) return trimmed.slice(0, 64);
  }

  // Leading uppercase name before "Chuyen tien"
  const leadUpper = clean.match(/^([A-Z]{2,}(?:\s+[A-Z0-9]{2,}){1,6})(?=\s+(?:Chuyen|chuyen|Chuyển|thanh|QR|-))/);
  if (leadUpper) return leadUpper[1].trim();

  // Generic uppercase sequence (3+ words) in header only (stop before receipt item list)
  const anyUpper = headerClean.match(/\b([A-Z]{2,}(?:\s+[A-Z]{2,}){1,5})\b/);
  if (anyUpper) return anyUpper[1].trim();

  return clean.split(/\s*[-–|]\s*/)[0].trim().slice(0, 48).toUpperCase();
}

/** Bản cũ từng cài sẵn một quy tắc mang tên người thật; gỡ khỏi máy và tài khoản đã lưu nó. */
const withoutRetired = (rules: TagRule[]) => rules.filter((r) => r?.id !== 'RULE-KIEN');

export function loadTagRules(): TagRule[] {
  try {
    if (typeof localStorage === 'undefined') return structuredClone(DEFAULT_TAG_RULES);
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(DEFAULT_TAG_RULES));
      return structuredClone(DEFAULT_TAG_RULES);
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length) {
      const kept = withoutRetired(parsed);
      let migrated = kept.length !== parsed.length;
      const next = kept.map((r: TagRule) => {
        if (r?.id === 'RULE-FUJIMART' && r.category === 'Mua sắm' && Number(r.hits ?? 0) <= 3) {
          migrated = true;
          return { ...r, category: 'Ăn uống' };
        }
        return r;
      });
      if (migrated) localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    }
    return structuredClone(DEFAULT_TAG_RULES);
  } catch {
    return structuredClone(DEFAULT_TAG_RULES);
  }
}

function canSyncTagRulesOverHttp(): boolean {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return false;
  if (typeof import.meta !== 'undefined' && (import.meta as any).env?.MODE === 'test') return false;
  return /^https?:/.test(window.location?.protocol || '');
}

function tagRulesEndpoint(): string {
  const apiBase = (typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_API_URL : '') || '';
  const dataMode = (typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_DATA_MODE : '') || 'synthetic_mock';
  return dataMode === 'backend' ? `${apiBase}/v2/tag-rules` : '/__local/tag-rules';
}

export async function syncTagRulesFromServer(): Promise<TagRule[] | null> {
  if (!canSyncTagRulesOverHttp()) return null;
  try {
    const res = await fetch(tagRulesEndpoint(), {
      method: 'GET',
      credentials: 'include',
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data?.rules) && data.rules.length > 0) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(withoutRetired(data.rules)));
      } catch {}
      return withoutRetired(data.rules);
    }
    return null;
  } catch {
    return null;
  }
}

export function saveTagRules(rules: TagRule[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(rules));
    }
  } catch {
    // Ignore storage quota errors cleanly
  }
  if (canSyncTagRulesOverHttp()) {
    const csrf = readCsrfCookie();
    void fetch(tagRulesEndpoint(), {
      method: 'PUT',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json', ...(csrf ? { 'X-FW-CSRF': csrf } : {}) },
      body: JSON.stringify({ rules }),
      signal: AbortSignal.timeout(3000),
    }).catch(() => {});
  }
}

export function resetDefaultTagRules(): TagRule[] {
  const fresh = structuredClone(DEFAULT_TAG_RULES);
  saveTagRules(fresh);
  return fresh;
}

export function clearTagRulesLocalCache(): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY);
  } catch {}
}

export function matchTagRule(
  description: string,
  kind: 'income' | 'expense' | 'unknown',
  rules: TagRule[],
): { rule: TagRule; counterparty: string } | { rule: null; counterparty: string } {
  const counterparty = extractCounterparty(description);
  const foldedDesc = foldText(description);
  const foldedCp = foldText(counterparty);

  // Prefer longest/most specific matching rule that agrees with transaction direction
  const sorted = [...rules].sort((a, b) => b.pattern.length - a.pattern.length);
  for (const rule of sorted) {
    const pat = foldText(rule.pattern).trim();
    if (!pat) continue;
    if (rule.kind && rule.kind !== 'any' && kind !== 'unknown' && rule.kind !== kind) continue;
    const hit =
      rule.matchField === 'counterparty'
        ? foldedCp.includes(pat) || foldedDesc.includes(pat)
        : foldedDesc.includes(pat);
    if (hit) return { rule, counterparty };
  }
  return { rule: null, counterparty };
}

export function upsertTagRule(
  rules: TagRule[],
  input: { pattern: string; category: string; customTag: string; kind?: 'income' | 'expense' | 'any'; matchField?: 'counterparty' | 'description'; autoConfirm?: boolean },
): TagRule[] {
  const normalizedPattern = foldText(input.pattern).toUpperCase().trim();
  if (!normalizedPattern) return rules;
  const now = new Date().toISOString();
  const existingIdx = rules.findIndex((r) => foldText(r.pattern).toUpperCase().trim() === normalizedPattern && (r.kind || 'any') === (input.kind || 'any'));
  const next = [...rules];
  if (existingIdx >= 0) {
    next[existingIdx] = {
      ...next[existingIdx],
      pattern: normalizedPattern,
      category: input.category || next[existingIdx].category,
      customTag: input.customTag.trim(),
      matchField: input.matchField ?? next[existingIdx].matchField,
      autoConfirm: input.autoConfirm ?? true,
      hits: next[existingIdx].hits + 1,
      updatedAt: now,
    };
  } else {
    next.unshift({
      id: 'RULE-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
      pattern: normalizedPattern,
      matchField: input.matchField ?? 'counterparty',
      category: input.category || 'Khác',
      customTag: input.customTag.trim() || normalizedPattern,
      kind: input.kind || 'any',
      autoConfirm: input.autoConfirm ?? true,
      hits: 1,
      updatedAt: now,
    });
  }
  saveTagRules(next);
  return next;
}

export function deleteTagRule(rules: TagRule[], id: string): TagRule[] {
  const next = rules.filter((r) => r.id !== id);
  saveTagRules(next);
  return next;
}

export function formatDescriptionWithTag(description: string, customTag?: string): string {
  const clean = description.replace(/^\[#[^\]]+\]\s*/g, '').trim();
  const tag = (customTag || '').trim();
  if (!tag) return clean.slice(0, 80).trim();
  const full = `[#${tag}] ${clean}`;
  return full.slice(0, 80).trim();
}

export function extractTagFromDescription(description: string): string | null {
  const m = description.match(/^\[#([^\]]+)\]/);
  return m ? m[1].trim() : null;
}
