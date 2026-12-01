/**
 * FR-AI-09 — kiểm số trước khi hiện.
 *
 * Model có thể viết sai một con số dù tool tính đúng. Trước khi trả câu trả lời cuối, tách mọi số tiền và
 * phần trăm trong từng câu rồi so với tập giá trị mà các tool của lượt đó đã trả về (lệch ≤ 5% thì coi là
 * làm tròn hợp lệ: "2,4 triệu" khớp 2.412.000 ₫). Số người dùng tự nói trong câu hỏi không bị chặn.
 * Câu có số không khớp bị thay bằng câu mẫu và ghi vi phạm `NUMERIC_MISMATCH` để đo.
 *
 * Giới hạn hiện tại: chưa sinh lại câu một lần trước khi thay (yêu cầu 2a), chưa kiểm ngày tháng.
 */
import type { OutputGuardrailResult } from './ai-guardrails.ts';

const RELATIVE_TOLERANCE = 0.05;
const MIN_CHECKED_VND = 1_000;
const MAX_TOOL_VALUES = 5_000;

export const NUMERIC_MISMATCH_TEMPLATE =
  '(Câu này có con số không khớp dữ liệu sổ cái nên đã được ẩn. Số chính xác nằm trong các bước và thẻ bằng chứng bên dưới.)';

const UNIT_MULTIPLIER: Array<[RegExp, number]> = [
  [/^(?:tỷ|tỉ|ty)$/i, 1_000_000_000],
  [/^(?:triệu|trieu|tr)$/i, 1_000_000],
  [/^(?:nghìn|ngàn|nghin|ngan|k)$/i, 1_000],
  [/^(?:đ|₫|vnd|vnđ|đồng|dong)$/i, 1],
];

// Số kiểu Việt Nam ("2.412.000", "2,4") hoặc kiểu Anh ("2,412,000", "2.4"), theo sau là đơn vị tiền hoặc %.
const AMOUNT_RE =
  /(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(tỷ|tỉ|triệu|trieu|tr|nghìn|ngàn|nghin|ngan|k|đồng|dong|vnđ|vnd|đ|₫|%)(?![\p{L}\d])(?:\s*(\d{1,3})\s*(?:nghìn|ngàn|k)(?![\p{L}\d]))?/giu;

function parseLocaleNumber(raw: string): number {
  if (/^\d{1,3}(?:\.\d{3})+$/.test(raw)) return Number(raw.replace(/\./g, ''));
  if (/^\d{1,3}(?:,\d{3})+$/.test(raw)) return Number(raw.replace(/,/g, ''));
  return Number(raw.replace(',', '.'));
}

function multiplierFor(unit: string): number {
  for (const [re, m] of UNIT_MULTIPLIER) if (re.test(unit)) return m;
  return 1;
}

export interface ExtractedNumber {
  kind: 'vnd' | 'percent';
  value: number;
  raw: string;
}

/** Tách số tiền (quy về VND) và phần trăm trong một đoạn văn. */
export function extractNumbers(text: string): ExtractedNumber[] {
  const out: ExtractedNumber[] = [];
  for (const m of String(text ?? '').matchAll(AMOUNT_RE)) {
    const base = parseLocaleNumber(m[1]);
    if (!Number.isFinite(base)) continue;
    if (m[2] === '%') {
      out.push({ kind: 'percent', value: base, raw: m[0] });
      continue;
    }
    let value = base * multiplierFor(m[2]);
    // "12 triệu 500 nghìn" / "1 tỷ 200k" → cộng phần lẻ.
    if (m[3] && multiplierFor(m[2]) >= 1_000_000) value += Number(m[3]) * 1_000;
    out.push({ kind: 'vnd', value: Math.round(value), raw: m[0] });
  }
  return out;
}

/** Thu mọi giá trị số trong kết quả tool (số, chuỗi số, và số tiền viết trong chuỗi mô tả). */
export function collectToolNumbers(payloads: unknown[]): number[] {
  const values: number[] = [];
  const seen = new Set<unknown>();
  const walk = (node: unknown, depth: number) => {
    if (values.length >= MAX_TOOL_VALUES || depth > 12 || node == null) return;
    if (typeof node === 'number') {
      if (Number.isFinite(node)) values.push(node);
      return;
    }
    if (typeof node === 'string') {
      const trimmed = node.trim();
      if (/^-?\d+(?:\.\d+)?$/.test(trimmed)) values.push(Number(trimmed));
      else for (const n of extractNumbers(trimmed)) values.push(n.value);
      return;
    }
    if (typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    for (const child of Array.isArray(node) ? node : Object.values(node as Record<string, unknown>)) walk(child, depth + 1);
  };
  for (const p of payloads) walk(p, 0);
  return values;
}

function matchesAny(candidate: ExtractedNumber, pool: number[]): boolean {
  const target = Math.abs(candidate.value);
  for (const raw of pool) {
    const v = Math.abs(raw);
    if (candidate.kind === 'percent') {
      // Tool có thể trả 12.5 (%) hoặc 0.125 (tỉ lệ).
      if (Math.abs(v - target) <= Math.max(0.5, target * RELATIVE_TOLERANCE)) return true;
      if (v <= 1 && Math.abs(v * 100 - target) <= Math.max(0.5, target * RELATIVE_TOLERANCE)) return true;
      continue;
    }
    if (Math.abs(v - target) <= Math.max(MIN_CHECKED_VND, target * RELATIVE_TOLERANCE)) return true;
  }
  return false;
}

function splitSentences(text: string): string[] {
  // Cắt sau dấu kết câu có khoảng trắng theo sau, hoặc sau xuống dòng; ghép lại bằng join('') ra nguyên văn.
  // Dấu chấm trong "2.412.000" không có khoảng trắng sau nên không bị cắt.
  return text.split(/(?<=[.!?])(?=\s)|(?<=\n)/);
}

export interface NumericCheckResult extends OutputGuardrailResult {
  numericMismatches: string[];
}

/**
 * Kiểm số trong câu trả lời so với kết quả tool. Không có tool nào chạy trong lượt thì bỏ qua
 * (câu trả lời khi đó là kiến thức chung, không có dữ liệu sổ cái để đối chiếu).
 */
export function verifyAnswerNumbers(
  checked: OutputGuardrailResult,
  toolPayloads: unknown[],
  question = '',
): NumericCheckResult {
  if (!toolPayloads.length) return { ...checked, numericMismatches: [] };
  const pool = [...collectToolNumbers(toolPayloads), ...extractNumbers(question).map((n) => n.value)];
  const mismatches: string[] = [];
  const sentences = splitSentences(checked.text).map((sentence) => {
    const bad = extractNumbers(sentence).filter(
      (n) => (n.kind === 'percent' || n.value >= MIN_CHECKED_VND) && !matchesAny(n, pool),
    );
    if (!bad.length) return sentence;
    mismatches.push(...bad.map((b) => b.raw));
    const lead = sentence.match(/^\s*/)?.[0] ?? '';
    const trail = sentence.slice(lead.length).match(/\s*$/)?.[0] ?? '';
    return lead + NUMERIC_MISMATCH_TEMPLATE + trail;
  });
  if (!mismatches.length) return { ...checked, numericMismatches: [] };
  return {
    text: sentences.join(''),
    verified: false,
    violations: [...checked.violations, 'NUMERIC_MISMATCH'],
    numericMismatches: mismatches,
  };
}
