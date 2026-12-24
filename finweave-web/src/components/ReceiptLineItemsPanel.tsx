import type { ScreenshotItem } from '../services/screenshots';
import { itemsTotal, splitProblem } from '../domain/screenshot-review';
import { money } from '../domain/selectors';
import { EXPENSE_CATEGORY_OPTIONS } from '../domain/tag-rules';
import { MoneyInput } from './MoneyInput';

export function ReceiptLineItemsPanel({
  items,
  total,
  split,
  disabled,
  onSplit,
  onChange,
}: {
  items: readonly ScreenshotItem[];
  total: string;
  split: boolean;
  disabled: boolean;
  onSplit: (split: boolean) => void;
  onChange: (lineNo: number, change: Partial<ScreenshotItem>) => void;
}) {
  const problem = splitProblem(items, total);
  return (
    <section className="receipt-items stack" aria-label="Các món trên hóa đơn">
      <div className="row between">
        <h4>{items.length} món trên hóa đơn</h4>
        <span className="small">Cộng lại: <strong>{money(itemsTotal(items).toString())}</strong></span>
      </div>
      <ul className="receipt-item-list">
        {items.map((item) => (
          <li key={item.lineNo}>
            <input
              className="receipt-item-name"
              aria-label={`Tên món ${item.lineNo}`}
              value={item.name}
              maxLength={140}
              disabled={disabled}
              onChange={(e) => onChange(item.lineNo, { name: e.target.value })}
            />
            <span className="small muted receipt-item-quantity">× {item.quantity.toLocaleString('vi-VN')}</span>
            <select
              aria-label={`Danh mục món ${item.lineNo}`}
              value={item.category}
              disabled={disabled}
              onChange={(e) => onChange(item.lineNo, { category: e.target.value })}
            >
              {[...EXPENSE_CATEGORY_OPTIONS, 'Chưa phân loại'].map((c) => <option key={c}>{c}</option>)}
            </select>
            <MoneyInput
              className="receipt-item-price"
              aria-label={`Thành tiền món ${item.lineNo}`}
              aria-invalid={!item.amount}
              placeholder="Điền giá"
              value={item.amount}
              disabled={disabled}
              onValueChange={(amount) => onChange(item.lineNo, { amount: amount === '0' ? '' : amount.slice(0, 15) })}
            />
          </li>
        ))}
      </ul>
      {problem && <p className="notice small">{problem}</p>}
      {items.length > 1 && (
        <label className="screenshot-check">
          <input type="checkbox" checked={split && !problem} disabled={disabled || !!problem} onChange={(e) => onSplit(e.target.checked)} />
          <span>Tách thành {items.length} giao dịch, mỗi món một giao dịch</span>
        </label>
      )}
    </section>
  );
}
