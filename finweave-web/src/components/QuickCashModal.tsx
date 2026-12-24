import { overdraftWarning } from '../domain/balance-warning';
import {useView} from '../app/view';
import {action} from '../app/actions';
import { useEffect, useMemo, useState } from 'react';
import { Banknote, Calculator, Check, Plus } from 'lucide-react';
import { useApp, MoneyValue } from '../app/context';
import { D, day, money } from '../domain/selectors';
import { accountLedgerSummary } from '../domain/transaction-history';
import { walletName } from '../domain/review-view';
import { CATEGORY_OPTIONS, formatDescriptionWithTag } from '../domain/tag-rules';
import { MoneyInput } from './MoneyInput';
import { Badge, Button, Modal } from './ui';

const QUICK_AMOUNTS = [
  { label: '20k', value: '20000' },
  { label: '50k', value: '50000' },
  { label: '100k', value: '100000' },
  { label: '200k', value: '200000' },
  { label: '500k', value: '500000' },
  { label: '1tr', value: '1000000' },
];

const DENOMINATIONS = [
  { label: '500k', unit: 500000 },
  { label: '200k', unit: 200000 },
  { label: '100k', unit: 100000 },
  { label: '50k', unit: 50000 },
  { label: '20k', unit: 20000 },
  { label: '10k', unit: 10000 },
];

/** FR-TXN-08: "Ghi chép nhanh" ghi thu chi vào mọi tài khoản đang dùng; phần kiểm đếm chỉ dành cho tiền mặt. */
export function QuickCashModal({
  open,
  onClose,
  initialTab = 'entry',
}: {
  open: boolean;
  onClose: () => void;
  initialTab?: 'entry' | 'count';
}) {
  const { store, performLatest, setToast, masked } = useApp();
  const { setAction, detail } = useView();
  const [tab, setTab] = useState<'entry' | 'count'>(initialTab);
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [account, setAccount] = useState('');
  const [countAccount, setCountAccount] = useState('');
  const [amount, setAmount] = useState('50000');
  const [category, setCategory] = useState<string>('Ăn uống');
  const [customTag, setCustomTag] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState('');
  const [observed, setObserved] = useState('');
  const [counts, setCounts] = useState<Record<number, number>>({});
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const accounts = useMemo(() => store?.accounts.filter((a) => !a.archived) ?? [], [store]);
  const cashAccounts = useMemo(() => accounts.filter((a) => a.kind === 'cash'), [accounts]);

  // Mỗi lần mở là một lần ghi mới: không giữ nội dung, nhãn hay số đếm của lần trước.
  useEffect(() => {
    if (!open || !store) return;
    setTab(initialTab); setKind('expense'); setAmount('50000'); setCategory('Ăn uống'); setCustomTag(''); setDescription('');
    setDate(day(store.clock)); setObserved(''); setCounts({}); setReason(''); setError('');
  }, [open, initialTab]);
  useEffect(() => {
    if (!accounts.some((a) => a.id === account)) setAccount((cashAccounts[0] ?? accounts[0])?.id ?? '');
    if (!cashAccounts.some((a) => a.id === countAccount)) setCountAccount(cashAccounts[0]?.id ?? '');
  }, [accounts, cashAccounts, account, countAccount]);

  if (!store || !open) return null;

  const nameOf = (id: string) => walletName(store.accounts.find((a) => a.id === id)?.name ?? 'tài khoản');
  const book = accountLedgerSummary(store, countAccount).balance;
  const variance = /^\d+$/.test(observed) ? D(observed).minus(book) : null;
  const countNotes = (unit: number, step: number) => {
    const next = { ...counts, [unit]: Math.max(0, (counts[unit] || 0) + step) };
    setCounts(next);
    setObserved(String(DENOMINATIONS.reduce((total, d) => total + d.unit * (next[d.unit] || 0), 0)));
  };
  const overdraft = kind === 'expense' && !masked ? overdraftWarning(store, { kind: 'event', data: { kind, account, amount, posting: 'posted' }, version: store.version, key: '' }) : '';
  const createAccount = (cash: boolean) => {
    onClose();
    const next = action(store, 'account');
    if (cash) next.fields = next.fields.map((f) => f.key === 'kind' ? { ...f, initial: 'cash' } : f.key === 'name' ? { ...f, initial: 'Tiền mặt' } : f);
    setAction(next);
  };
  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await work(); } catch (err) { setError((err as Error).message); } finally { setBusy(false); }
  };

  const submitEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!accounts.some((a) => a.id === account)) { setError('Hãy chọn tài khoản.'); return; }
    if (!/^\d+$/.test(amount) || D(amount).lte(0)) { setError('Nhập số tiền lớn hơn 0.'); return; }
    await run(async () => {
      await performLatest('event', { kind, account, amount, date: date || day(store.clock), description: formatDescriptionWithTag(description.trim() || category, customTag), category, posting: 'posted' });
      setToast(masked ? `Đã ghi khoản ${kind === 'income' ? 'thu' : 'chi'}.` : kind === 'income' ? `Đã ghi khoản thu ${money(amount)} vào ${nameOf(account)}.` : `Đã ghi khoản chi ${money(amount)} từ ${nameOf(account)}.`);
      onClose();
    });
  };

  const submitCount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!/^\d+$/.test(observed)) { setError('Nhập số tiền bạn đếm được. Không còn đồng nào thì nhập 0.'); return; }
    await run(async () => {
      const saved = await performLatest('cashCount', { account: countAccount, observed, reason: reason.trim() || 'Kiểm đếm tiền mặt' });
      onClose();
      // Lệch thì mở luôn việc cần xử lý, người dùng không phải tự đi tìm.
      const found = saved.reviews.find((r) => r.type === 'cash' && r.status === 'open' && r.account === countAccount);
      setToast(found ? '' : 'Tiền mặt khớp với sổ, không cần làm gì thêm.');
      if (found) detail({ type: 'review', id: found.id });
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      lockClose={busy}
      className="quick-cash"
      title="Ghi chép nhanh"
      description="Ghi một khoản thu hoặc chi vào bất kỳ tài khoản nào, hoặc đếm lại tiền mặt xem có khớp với sổ không."
    >
      <div className="stack">
        <div className="segmented" role="tablist" aria-label="Bạn muốn làm gì">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'entry'}
            className={tab === 'entry' ? 'active' : ''}
            onClick={() => { setTab('entry'); setError(''); }}
          >
            <Banknote size={16} aria-hidden="true" /> Ghi thu, chi
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'count'}
            className={tab === 'count' ? 'active' : ''}
            onClick={() => { setTab('count'); setError(''); }}
          >
            <Calculator size={16} aria-hidden="true" /> Đếm tiền mặt
          </button>
        </div>

        {tab === 'entry' && !accounts.length ? (
          <div className="stack"><p className="notice warning">Bạn chưa có tài khoản nào. Tạo một tài khoản để bắt đầu ghi thu, chi.</p><Button variant="primary" onClick={() => createAccount(false)}>Tạo tài khoản</Button></div>
        ) : tab === 'count' && !cashAccounts.length ? (
          <div className="stack"><p className="notice warning">Chưa có tài khoản tiền mặt. Tạo một tài khoản tiền mặt rồi quay lại đếm.</p><Button variant="primary" onClick={() => createAccount(true)}>Tạo tài khoản tiền mặt</Button></div>
        ) : tab === 'entry' ? (
          <form onSubmit={submitEntry} className="stack">
            <div className="segmented">
              <button
                type="button"
                className={kind === 'expense' ? 'active' : ''}
                aria-pressed={kind === 'expense'}
                onClick={() => { setKind('expense'); if (category === 'Thu nhập') setCategory('Ăn uống'); }}
              >
                Tiền ra (Chi tiêu)
              </button>
              <button
                type="button"
                className={kind === 'income' ? 'active' : ''}
                aria-pressed={kind === 'income'}
                onClick={() => { setKind('income'); setCategory('Thu nhập'); }}
              >
                Tiền vào (Thu nhập)
              </button>
            </div>

            <div className="field">
              <label htmlFor="qc-amount">Số tiền (VND)</label>
              <MoneyInput id="qc-amount" value={amount} onValueChange={setAmount} disabled={busy} />
              <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                {QUICK_AMOUNTS.map((chip) => (
                  <button
                    key={chip.value}
                    type="button"
                    className={`chip ${amount === chip.value ? 'active' : ''}`}
                    onClick={() => setAmount(chip.value)}
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label htmlFor="qc-account">{kind === 'income' ? 'Tài khoản nhận tiền' : 'Tài khoản trả tiền'}</label>
                <select id="qc-account" value={account} onChange={(e) => setAccount(e.target.value)} disabled={busy}>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>{masked ? 'Tài khoản ' + (accounts.indexOf(a) + 1) : a.name}</option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="qc-date">Ngày giao dịch</label>
                <input
                  id="qc-date"
                  type="date"
                  min={store.tracking}
                  max={day(store.clock)}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  disabled={busy}
                />
              </div>

              <div className="field">
                <label htmlFor="qc-category">Danh mục</label>
                <select id="qc-category" value={category} onChange={(e) => setCategory(e.target.value)} disabled={busy}>
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="qc-tag">Nhãn (không bắt buộc)</label>
                <input
                  id="qc-tag"
                  maxLength={32}
                  value={customTag}
                  onChange={(e) => setCustomTag(e.target.value)}
                  placeholder="VD: Cafe sáng, Gửi xe"
                  disabled={busy}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="qc-desc">Nội dung (không bắt buộc)</label>
              <input
                id="qc-desc"
                maxLength={70}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={kind === 'income' ? 'Ví dụ: Lương tháng 12' : 'Ví dụ: Bữa trưa'}
                disabled={busy}
              />
            </div>

            {overdraft && <p className="notice warning" role="status">{overdraft}</p>}
            {error && <div className="notice error" role="alert">{error}</div>}
            <div className="dialog-footer">
              <Button type="button" onClick={onClose} disabled={busy}>Đóng</Button>
              <Button type="submit" variant="primary" disabled={busy}>
                <Check size={16} aria-hidden="true" /> {kind === 'income' ? 'Lưu khoản thu' : 'Lưu khoản chi'}
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={submitCount} className="stack">
            <div className="field">
              <label htmlFor="qc-count-account">Tài khoản tiền mặt</label>
              <select id="qc-count-account" value={countAccount} disabled={busy} onChange={(e) => setCountAccount(e.target.value)}>{cashAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
            </div>
            <div className="notice info row between">
              <span>Sổ đang ghi</span>
              <strong><MoneyValue value={book} /></strong>
            </div>

            <div>
              <p className="small muted" style={{ marginBottom: 8 }}>Bấm số tờ mỗi loại để cộng tự động, hoặc nhập thẳng tổng ở dưới:</p>
              <div className="denom-grid">
                {DENOMINATIONS.map((d) => (
                  <div key={d.unit} className="denom-chip">
                    <span>{d.label}</span>
                    <div className="row" style={{ gap: 4 }}>
                      <button
                        type="button"
                        className="chip"
                        aria-label={`Bớt một tờ ${d.label}`}
                        onClick={() => countNotes(d.unit, -1)}
                      >-</button>
                      <strong>{counts[d.unit] || 0}</strong>
                      <button
                        type="button"
                        className="chip"
                        aria-label={`Thêm một tờ ${d.label}`}
                        onClick={() => countNotes(d.unit, 1)}
                      ><Plus size={12} /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor="qc-observed">Số tiền bạn đếm được (VND)</label>
              <MoneyInput id="qc-observed" value={observed} onValueChange={setObserved} disabled={busy} />
              {variance && (
                <div className="row" style={{ marginTop: 6 }} role="status">
                  <Badge tone={variance.isZero() ? '' : 'warning'}>{variance.isZero() ? 'Khớp với sổ' : <>{variance.gt(0) ? 'Thừa ' : 'Thiếu '}<MoneyValue value={variance.abs().toFixed(0)} /></>}</Badge>
                </div>
              )}
            </div>

            <div className="field">
              <label htmlFor="qc-reason">Ghi chú (không bắt buộc)</label>
              <input id="qc-reason" value={reason} onChange={(e) => setReason(e.target.value)} disabled={busy} />
            </div>

            {error && <div className="notice error" role="alert">{error}</div>}
            <div className="dialog-footer">
              <Button type="button" onClick={onClose} disabled={busy}>Đóng</Button>
              <Button type="submit" variant="primary" disabled={busy}>
                <Check size={16} aria-hidden="true" /> Lưu số đếm được
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
