// Dọn sổ: cho xem từng thay đổi trước, người dùng bỏ chọn được, chỉ ghi khi bấm Xác nhận (luật AI: mọi thao tác ghi do AI đề xuất phải xem trước).
import { useState } from 'react';
import type { HygieneIssue } from '../domain/data-hygiene';
import { fmtDate } from '../domain/selectors';
import { MoneyValue } from '../app/context';
import { Button, Modal } from './ui';

/** Các thay đổi sẽ hỏi trong một lần dọn: gắn danh mục còn thiếu và nhớ tên cửa hàng. */
export function cleanupChanges(issues: readonly HygieneIssue[], maxCategories = 5, maxMerchants = 3): HygieneIssue[] {
  return [
    ...issues.filter((i) => i.type === 'uncategorized' && i.suggestedCategory).slice(0, maxCategories),
    ...issues.filter((i) => i.type === 'dirty_merchant' && i.suggestedCanonicalMerchant).slice(0, maxMerchants),
  ];
}

/** Số mục chưa đưa vào lần dọn này. */
export const cleanupLeft = (issues: readonly HygieneIssue[]) => cleanupChanges(issues, Infinity, Infinity).length - cleanupChanges(issues).length;

/** Đoạn chữ trên sao kê dùng để nhận ra cửa hàng ở các lần sau. */
export const merchantPattern = (issue: HygieneIssue) => issue.currentDescription.split(/\s+/)[0] || issue.currentDescription;

export function HygieneCleanupModal({ changes, left, busy, onConfirm, onClose }: {
  changes: HygieneIssue[];
  left: number;
  busy: boolean;
  onConfirm: (selected: HygieneIssue[]) => void;
  onClose: () => void;
}) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const selected = changes.filter((c) => !skipped.includes(c.id));
  return (
    <Modal open lockClose={busy} onClose={onClose} title="Xem trước khi dọn sổ" description="Chưa có gì được lưu. Bỏ chọn mục bạn không muốn đổi rồi bấm Xác nhận.">
      <div className="stack" style={{ gap: 8 }}>
        {changes.map((c) => (
          <label key={c.id} className="check" style={{ alignItems: 'flex-start' }}>
            <input type="checkbox" checked={!skipped.includes(c.id)} disabled={busy} onChange={(e) => setSkipped(e.target.checked ? skipped.filter((x) => x !== c.id) : [...skipped, c.id])} />
            <span className="break">
              {c.type === 'uncategorized'
                ? <><strong>{c.currentDescription || 'Giao dịch'}</strong> <MoneyValue value={String(c.amountVnd)} /> ngày {fmtDate(c.date)}<br /><span className="small muted">Danh mục: {c.currentCategory || 'Chưa phân loại'} → {c.suggestedCategory}</span></>
                : <><strong>Nhớ tên cửa hàng</strong><br /><span className="small muted">Lần sau thấy “{merchantPattern(c)}” thì hiểu là {c.suggestedCanonicalMerchant}, danh mục {c.suggestedCategory || 'Khác'}</span></>}
            </span>
          </label>
        ))}
        {left > 0 && <p className="small muted">Còn {left} mục nữa. Dọn xong lần này, bạn bấm lại để xem tiếp.</p>}
        <p className="small muted">Số tiền và số dư không đổi. Bạn hoàn tác được ở mục Nhật ký AI.</p>
        <div className="dialog-footer">
          <Button disabled={busy} onClick={onClose}>Hủy</Button>
          <Button variant="primary" disabled={busy || !selected.length} onClick={() => onConfirm(selected)}>{busy ? 'Đang lưu…' : `Xác nhận ${selected.length} thay đổi`}</Button>
        </div>
      </div>
    </Modal>
  );
}
