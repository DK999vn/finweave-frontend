import type { Field } from '../components/ActionForm';
import { quantityIssue } from './quantity-input';

/** Kiểm các ô của form ghi sổ trước khi gọi máy chủ. Ô đang ẩn thì bỏ qua. */
export function fieldIssues(fields: Field[], data: Record<string, string>): { key: string; message: string }[] {
  const issues: { key: string; message: string }[] = [];
  for (const f of fields) {
    if (f.when && !f.when(data)) continue;
    const value = data[f.key];
    const add = (message: string) => issues.push({ key: f.key, message });
    if (f.required && !value?.trim()) add('Vui lòng nhập trường này.');
    if (f.type === 'money' && value && !/^\d{1,15}$/.test(value)) add('Nhập số tiền VND nguyên, tối đa 15 chữ số.');
    if (f.type === 'quantity' && value?.trim()) { const issue = quantityIssue(value); if (issue) add(issue); }
    if (f.type === 'date' && f.max && value > f.max) add('Ngày không được ở tương lai.');
    if (f.type === 'select' && value && !(f.optionsFor?.(data) ?? f.options)?.some((o) => o.value === value)) add('Chọn một lựa chọn phù hợp.');
  }
  return issues;
}
