import { overdraftWarning } from '../domain/balance-warning';
import {useView} from '../app/view';
import {action} from '../app/actions';
import { useEffect, useMemo, useState } from 'react';
import { Banknote, Calculator, Check, Plus } from 'lucide-react';
import { useApp, MoneyValue } from '../app/context';
import { day, money, periodPreset, snapshot } from '../domain/selectors';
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

export function QuickCashModal({
  open,
  onClose,
  initialTab = 'entry',
}: {
  open: boolean;
  onClose: () => void;
  initialTab?: 'entry' | 'count';
}) {
  const { store, perform, setToast, masked } = useApp();
  const {setAction}=useView();
  const [tab, setTab] = useState<'entry' | 'count'>(initialTab);
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [account, setAccount] = useState('');
  const [amount, setAmount] = useState('50000');
  const [category, setCategory] = useState<string>('Ăn uống');
  const [customTag, setCustomTag] = useState('Tiền mặt ví');
  const [description, setDescription] = useState('Chi tiêu tiền mặt');
  const [date, setDate] = useState('');
  const [observed, setObserved] = useState('');
  const [counts, setCounts] = useState<Record<number, number>>({ 500000: 0, 200000: 0, 100000: 0, 50000: 0, 20000: 0, 10000: 0 });
  const [reason, setReason] = useState('Kiểm đếm thực tế trong ví');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const cashAccounts = useMemo(
    () => (store?.accounts.filter((a) => a.kind === 'cash' && !a.archived) ?? []),
    [store],
  );
  const allAccounts = useMemo(
    () => (store?.accounts.filter((a) => !a.archived) ?? []),
    [store],
  );

  useEffect(() => {
    if (!store) return;
    if (!cashAccounts.some(a=>a.id===account)) setAccount(cashAccounts[0]?.id || '');
    if (!date) setDate(day(store.clock));
  }, [store, account, date, cashAccounts, allAccounts]);

  const snap = useMemo(() => {
    if (!store) return null;
    return snapshot(store, periodPreset('month', store));
  }, [store]);

  const selectedBalance = snap?.balances.find((b) => b.id === (account || cashAccounts[0]?.id))?.balance ?? '0';

  useEffect(() => {
    if (open && selectedBalance && !observed) {
      setObserved(selectedBalance);
    }
  }, [open, selectedBalance, observed]);

  if (!store || !open) return null;

  const countedFromNotes = DENOMINATIONS.reduce((sumVal, d) => sumVal + d.unit * (counts[d.unit] || 0), 0);
  const overdraft = kind === 'expense' && !masked ? overdraftWarning(store, { kind: 'event', data: { kind, account, amount, posting: 'posted' }, version: store.version, key: '' }) : '';
  const variance = Number(observed || '0') - Number(selectedBalance || '0');

  const submitEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if(!cashAccounts.some(a=>a.id===account)){setError('Hãy chọn tài khoản tiền mặt.');return;}
    if (!/^\d+$/.test(amount) || Number(amount) <= 0) {
      setError('Nhập số tiền VND hợp lệ (> 0).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await perform({
        kind: 'event',
        data: {
          kind,
          account,
          amount,
          date: date || day(store.clock),
          description: formatDescriptionWithTag(description || (kind === 'income' ? 'Thu tiền mặt' : 'Chi tiền mặt'), customTag),
          category: kind === 'income' && category === 'Ăn uống' ? 'Thu nhập' : category,
          posting: 'posted',
        },
        version: store.version,
        key: crypto.randomUUID(),
      });
      setToast(`Đã ghi ${kind === 'income' ? 'thu' : 'chi'} tiền mặt ${money(amount)}.`);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const submitCount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!/^\d+$/.test(observed)) {
      setError('Nhập tổng số tiền thực tế kiểm đếm (>= 0).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await perform({
        kind: 'cashCount',
        data: {
          account,
          observed,
          reason: reason || 'Kiểm đếm tiền mặt thực tế',
        },
        version: store.version,
        key: crypto.randomUUID(),
      });
      setToast(variance === 0 ? 'Kiểm đếm tiền mặt khớp sổ 100%.' : `Đã ghi nhận chênh lệch kiểm đếm (${variance > 0 ? '+' : ''}${money(String(variance))}) vào Review.`);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      lockClose={busy}
      title="Ví Tiền mặt · Nhập nhanh & Kiểm đếm"
      description="Ghi thu/chi tiền mặt thủ công ngay lập tức hoặc đối chiếu số tờ tiền thực tế trong ví."
    >
      <div className="stack">
        <div className="segmented" role="tablist" aria-label="Chế độ tiền mặt">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'entry'}
            className={tab === 'entry' ? 'active' : ''}
            onClick={() => { setTab('entry'); setError(''); }}
          >
            <Banknote size={16} /> Ghi thu / chi nhanh
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'count'}
            className={tab === 'count' ? 'active' : ''}
            onClick={() => { setTab('count'); setError(''); }}
          >
            <Calculator size={16} /> Kiểm đếm tiền trong ví
          </button>
        </div>

        {!cashAccounts.length ? <div className="stack"><p className="notice warning">Chưa có tài khoản tiền mặt. Tạo tài khoản để ghi thu, chi và kiểm đếm.</p><Button variant="primary" onClick={()=>{onClose();const next=action(store,'account');next.fields=next.fields.map(f=>f.key==='kind'?{...f,initial:'cash'}:f.key==='name'?{...f,initial:'Tiền mặt'}:f);setAction(next);}}>Tạo tài khoản tiền mặt</Button></div> : tab === 'entry' ? (
          <form onSubmit={submitEntry} className="stack">
            <div className="segmented">
              <button
                type="button"
                className={kind === 'expense' ? 'active' : ''}
                onClick={() => {
                  setKind('expense');
                  if (description === 'Thu tiền mặt') setDescription('Chi tiêu tiền mặt');
                }}
              >
                Tiền ra (Chi tiêu)
              </button>
              <button
                type="button"
                className={kind === 'income' ? 'active' : ''}
                onClick={() => {
                  setKind('income');
                  setCategory('Thu nhập');
                  if (description === 'Chi tiêu tiền mặt') setDescription('Thu tiền mặt');
                }}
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
                <label htmlFor="qc-account">Tài khoản nguồn</label>
                <select id="qc-account" value={account} onChange={(e) => setAccount(e.target.value)} disabled={busy}>
                  {cashAccounts.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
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
                <label htmlFor="qc-tag">Nhãn #Tag tùy chọn</label>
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
              <label htmlFor="qc-desc">Nội dung</label>
              <input
                id="qc-desc"
                maxLength={70}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={busy}
              />
            </div>

            {overdraft && <p className="notice warning" role="status">{overdraft}</p>}
            {error && <div className="notice error" role="alert">{error}</div>}
            <div className="dialog-footer">
              <Button type="button" onClick={onClose} disabled={busy}>Đóng</Button>
              <Button type="submit" variant="primary" disabled={busy}>
                <Check size={16} /> Lưu {kind === 'income' ? 'thu' : 'chi'} tiền mặt
              </Button>
            </div>
          </form>
        ) : (
          <form onSubmit={submitCount} className="stack"><div className="field"><label htmlFor="qc-count-account">Tài khoản tiền mặt</label><select id="qc-count-account" value={account} disabled={busy} onChange={e=>{setAccount(e.target.value);setObserved(snap?.balances.find(b=>b.id===e.target.value)?.balance??'0');}}>{cashAccounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
            <div className="notice info row between">
              <span>Số dư sổ sách ví tiền mặt ({cashAccounts.find(a=>a.id===account)?.name || 'Tiền mặt'}):</span>
              <strong><MoneyValue value={selectedBalance} /></strong>
            </div>

            <div>
              <p className="small muted" style={{ marginBottom: 8 }}>Đếm nhanh theo mệnh giá tờ tiền (tùy chọn):</p>
              <div className="denom-grid">
                {DENOMINATIONS.map((d) => (
                  <div key={d.unit} className="denom-chip">
                    <span>{d.label}</span>
                    <div className="row" style={{ gap: 4 }}>
                      <button
                        type="button"
                        className="chip"
                        onClick={() => {
                          const next = { ...counts, [d.unit]: Math.max(0, (counts[d.unit] || 0) - 1) };
                          setCounts(next);
                          const total = DENOMINATIONS.reduce((s, item) => s + item.unit * (next[item.unit] || 0), 0);
                          setObserved(String(total));
                        }}
                      >-</button>
                      <strong>{counts[d.unit] || 0}</strong>
                      <button
                        type="button"
                        className="chip"
                        onClick={() => {
                          const next = { ...counts, [d.unit]: (counts[d.unit] || 0) + 1 };
                          setCounts(next);
                          const total = DENOMINATIONS.reduce((s, item) => s + item.unit * (next[item.unit] || 0), 0);
                          setObserved(String(total));
                        }}
                      ><Plus size={12} /></button>
                    </div>
                  </div>
                ))}
              </div>
              {countedFromNotes > 0 && (
                <p className="small muted" style={{ marginTop: 6 }}>Tổng mệnh giá vừa đếm: <strong>{money(String(countedFromNotes))}</strong></p>
              )}
            </div>

            <div className="field">
              <label htmlFor="qc-observed">Tổng tiền mặt thực tế (VND)</label>
              <MoneyInput id="qc-observed" value={observed} onValueChange={setObserved} disabled={busy} />
              <div className="row" style={{ marginTop: 6 }}>
                <Badge tone={variance === 0 ? '' : 'warning'}>
                  {variance === 0
                    ? 'Khớp sổ 0 ₫'
                    : variance > 0
                      ? `Thừa +${money(String(variance))}`
                      : `Thiếu ${money(String(variance))}`}
                </Badge>
              </div>
            </div>

            <div className="field">
              <label htmlFor="qc-reason">Ghi chú kiểm đếm</label>
              <input id="qc-reason" value={reason} onChange={(e) => setReason(e.target.value)} disabled={busy} />
            </div>

            {error && <div className="notice error" role="alert">{error}</div>}
            <div className="dialog-footer">
              <Button type="button" onClick={onClose} disabled={busy}>Đóng</Button>
              <Button type="submit" variant="primary" disabled={busy}>
                <Check size={16} /> Ghi nhận kiểm đếm
              </Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  );
}
