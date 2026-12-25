import { useState } from 'react';

/** Ô tiền đọc "1.234.567"; ô phần trăm đọc cả "7,5" lẫn "7.5". Chữ lạ thì bỏ qua. */
export function parseSheetNumber(raw: string, decimal = false): number {
  const cleaned = decimal ? raw.replace(',', '.').replace(/[^\d.-]/g, '') : raw.replace(/[^\d-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

/** Ô số trong bảng tính: đang gõ thì để nguyên chữ người dùng gõ, rời ô thì hiện có dấu phân cách nghìn.
 * Không đổi chữ lúc con trỏ vào ô: làm vậy mất phần đang bôi đen, số gõ mới bị nối vào số cũ. */
export function SheetNumberInput({ label, value, onValue, masked, decimal = false, id }: { label: string; value: number; onValue: (n: number) => void; masked: boolean; decimal?: boolean; id?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = value.toLocaleString('vi-VN', { maximumFractionDigits: decimal ? 1 : 0 });
  return (
    <input
      id={id}
      aria-label={label}
      className="pa-cell-input pa-num-cell"
      inputMode={decimal ? 'decimal' : 'numeric'}
      disabled={masked}
      value={masked ? '•••' : draft ?? shown}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        setDraft(e.target.value);
        onValue(parseSheetNumber(e.target.value, decimal));
      }}
    />
  );
}
