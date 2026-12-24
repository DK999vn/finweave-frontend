import type { ScreenshotItem, ScreenshotRow, ScreenshotScan } from '../services/screenshots';
import { extractCounterparty, matchTagRule, type TagRule } from './tag-rules';

const vnd = (value: bigint) => new Intl.NumberFormat('vi-VN').format(value) + ' ₫';
export const itemsTotal = (items: readonly ScreenshotItem[]) => items.reduce((sum, item) => sum + BigInt(item.amount || 0), 0n);

/** Hóa đơn lấy danh mục của nhóm món tốn nhiều tiền nhất. */
export function receiptCategory(items: readonly ScreenshotItem[]): string | undefined {
  const byCategory = new Map<string, bigint>();
  for (const item of items) {
    if (item.category !== 'Chưa phân loại') byCategory.set(item.category, (byCategory.get(item.category) ?? 0n) + BigInt(item.amount || 0));
  }
  return [...byCategory].sort((a, b) => (b[1] > a[1] ? 1 : b[1] < a[1] ? -1 : 0))[0]?.[0];
}

export function applyRules(rows: readonly ScreenshotRow[], rules: TagRule[], items: readonly ScreenshotItem[] = []): ScreenshotRow[] {
  return rows.map((row) => {
    const { rule, counterparty } = matchTagRule(row.description, row.kind, rules);
    const chosen = row.category && row.category !== 'Chưa phân loại' ? row.category : undefined;
    return {
      ...row,
      counterparty: counterparty || extractCounterparty(row.description),
      category: chosen ?? rule?.category ?? (rows.length === 1 ? receiptCategory(items) : undefined) ?? (row.kind === 'income' ? 'Thu nhập' : 'Chưa phân loại'),
      customTag: row.customTag ?? rule?.customTag ?? '',
      matchedPattern: rule?.pattern,
    };
  });
}

export const isBlocked = (row: ScreenshotRow) => row.warnings.some((w) => w.startsWith('BLOCKED:'));

/** Việc còn thiếu trước khi ghi được dòng này, viết để người dùng làm theo. */
export function missingInRow(row: ScreenshotRow): string | null {
  const missing = [
    row.kind === 'unknown' && 'chọn tiền vào hay tiền ra',
    !row.amount && 'điền số tiền',
    !row.date && 'điền ngày',
    !row.description.trim() && 'điền nội dung',
  ].filter(Boolean);
  return missing.length ? missing.join(', ') : null;
}

/** Vì sao chưa tách được hóa đơn theo món; null là tách được. */
export function splitProblem(items: readonly ScreenshotItem[], total: string): string | null {
  const unpriced = items.filter((item) => !item.amount).length;
  if (unpriced) return `Còn ${unpriced} món chưa có giá. Điền giá để tách được theo món.`;
  if (items.some((item) => !item.name.trim())) return 'Còn món chưa có tên.';
  const diff = itemsTotal(items) - BigInt(total || 0);
  if (diff === 0n) return null;
  return `Các món cộng lại ${diff > 0n ? 'nhiều hơn' : 'ít hơn'} hóa đơn ${vnd(diff > 0n ? diff : -diff)}. Sửa giá món cho khớp để tách được, hoặc lưu cả hóa đơn thành một giao dịch.`;
}

/** Dạng món hàng mà thẻ xác nhận của Trợ lý đang dùng. */
export const chatLineItems = (scan: ScreenshotScan) =>
  (scan.items ?? []).filter((item) => item.amount).map((item) => ({
    lineNo: item.lineNo,
    skuCode: item.sku,
    itemName: item.name,
    category: item.category,
    quantity: item.quantity,
    unitPriceVnd: Number(item.unitPrice || item.amount),
    lineTotalVnd: Number(item.amount),
  }));
