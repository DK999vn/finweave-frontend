import { Split } from 'lucide-react';
import { useApp } from '../app/context';
import type { ParsedReceiptLineItem } from '../domain/receipt-split';
import { CATEGORY_OPTIONS } from '../domain/tag-rules';
import { Badge } from './ui';

const fmtVnd = (n: number, masked = false) =>
  masked ? '•••• ₫' : `${new Intl.NumberFormat('vi-VN').format(Math.round(n))} ₫`;

export function ReceiptLineItemsPanel({
  items,
  totalVnd,
  splitMode,
  disabled = false,
  onToggleSplitMode,
  onChangeItemCategory,
}: {
  items: readonly ParsedReceiptLineItem[];
  totalVnd: number;
  splitMode: boolean;
  disabled?: boolean;
  onToggleSplitMode: (split: boolean) => void;
  onChangeItemCategory: (lineNo: number, category: string) => void;
}) {
  const masked = Boolean(useApp()?.masked);
  if (items.length < 2) return null;
  const itemsSum = items.reduce((s, it) => s + it.lineTotalVnd, 0);
  const balanced = totalVnd <= 0 || Math.abs(itemsSum - totalVnd) <= 500;

  return (
    <div className="card stack" style={{ padding: '12px 14px', gap: 10 }}>
      <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="row" style={{ gap: 8 }}>
          <Split size={16} />
          <strong>Chi tiết hóa đơn ({items.length} món)</strong>
          <Badge tone={balanced ? 'positive' : 'warning'}>
            Tổng các món: {fmtVnd(itemsSum, masked)}
          </Badge>
        </div>
        <label className="row small" style={{ gap: 6, cursor: disabled ? 'default' : 'pointer' }}>
          <input
            type="checkbox"
            checked={splitMode}
            disabled={disabled}
            onChange={(e) => onToggleSplitMode(e.target.checked)}
          />
          <span>Tách thành {items.length} giao dịch theo từng món</span>
        </label>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table className="table small">
          <thead>
            <tr>
              <th>#</th>
              <th>Mặt hàng</th>
              <th>SL</th>
              <th>Phân loại</th>
              <th>Thành tiền</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.lineNo}>
                <td>{it.lineNo}</td>
                <td>
                  <strong>{it.itemName}</strong>
                  <div className="meta muted">
                    {it.needTier === 'needs' ? 'Thiết yếu' : it.needTier === 'wants' ? 'Linh hoạt' : 'Phát sinh'}
                  </div>
                </td>
                <td>{it.quantity}</td>
                <td>
                  <select
                    aria-label={`Danh mục món ${it.itemName}`}
                    value={it.category}
                    disabled={disabled}
                    onChange={(e) => onChangeItemCategory(it.lineNo, e.target.value)}
                  >
                    {CATEGORY_OPTIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </td>
                <td><strong>{fmtVnd(it.lineTotalVnd, masked)}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
