import { useState } from 'react';
import type { Command, Store } from '../domain/model';
import { CATEGORY_OPTIONS } from '../domain/tag-rules';
import { detectStoreDuplicateAndAnomaly } from '../domain/record-checks';

export interface PrefillRecordValues {
  accountId: string;
  kind: 'expense' | 'income';
  amountVnd: string;
  category: string;
  date: string;
  description: string;
  source?: string;
}

export function QuickRecordFormModal({
  initial,
  store,
  onClose,
  onSave,
}: {
  initial: PrefillRecordValues;
  store: Store;
  onClose: () => void;
  onSave: (cmd: Command) => Promise<void>;
}) {
  const [form, setForm] = useState<PrefillRecordValues>(initial);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const amtNum = BigInt(String(form.amountVnd || '0').replace(/[^\d]/g, '') || '0');
  const checks = detectStoreDuplicateAndAnomaly(store, {
    accountId: form.accountId,
    amountVnd: amtNum,
    date: form.date,
    category: form.category,
    description: form.description,
    kind: form.kind,
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (amtNum <= 0n) {
      setErr('Số tiền phải lớn hơn 0.');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      await onSave({
        kind: 'event',
        key: crypto.randomUUID(),
        version: store.version,
        data: {
          kind: form.kind,
          account: form.accountId,
          amount: amtNum.toString(),
          date: form.date,
          category: form.category,
          description: form.description || form.category,
          posting: 'posted',
          source: form.source || 'chat',
        },
      });
      onClose();
    } catch (ex: any) {
      setErr(ex?.message || 'Không lưu được giao dịch.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Mở form ghi giao dịch điền sẵn">
      <form className="card stack" style={{ maxWidth: 460, width: '92%', padding: 16, gap: 10 }} onSubmit={submit}>
        <div className="row between">
          <strong>Form ghi giao dịch điền sẵn</strong>
          <button type="button" className="btn" onClick={onClose}>Đóng</button>
        </div>
        {(checks.duplicateWarning || checks.anomalyWarning) && (
          <div className="notice warning small">
            {checks.duplicateWarning && <p>{checks.duplicateWarning}</p>}
            {checks.anomalyWarning && <p>{checks.anomalyWarning}</p>}
          </div>
        )}
        <label className="small stack">Loại
          <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as 'expense' | 'income' })}>
            <option value="expense">Chi tiêu</option>
            <option value="income">Thu nhập</option>
          </select>
        </label>
        <label className="small stack">Số tiền (VND)
          <input inputMode="numeric" value={form.amountVnd} onChange={(e) => setForm({ ...form, amountVnd: e.target.value })} />
        </label>
        <label className="small stack">Danh mục
          <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {[...new Set([...CATEGORY_OPTIONS, 'Thu nhập', 'Chưa phân loại'])].map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="small stack">Tài khoản
          <select value={form.accountId} onChange={(e) => setForm({ ...form, accountId: e.target.value })}>
            {store.accounts.filter((a) => !a.archived).map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </label>
        <label className="small stack">Ngày (YYYY-MM-DD)
          <input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
        </label>
        <label className="small stack">Ghi chú · Nguồn: {form.source || 'chat'}
          <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </label>
        {err && <p className="notice error small">{err}</p>}
        <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={onClose}>Hủy</button>
          <button type="submit" className="btn primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu vào sổ'}</button>
        </div>
      </form>
    </div>
  );
}
