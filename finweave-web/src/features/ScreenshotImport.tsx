import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, ImageUp, Loader2, Upload } from 'lucide-react';
import { Link } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useApp } from '../app/context';
import { useView } from '../app/view';
import { Button } from '../components/ui';
import { ReceiptLineItemsPanel } from '../components/ReceiptLineItemsPanel';
import { ScreenshotRowCard } from '../components/ScreenshotRowCard';
import { TagRuleManager } from '../components/TagRuleManager';
import { dataMode } from '../services/api';
import { saveInput, saveScreenshot, scanScreenshot, screenshotDateError, type ScreenshotItem, type ScreenshotResult, type ScreenshotRow, type ScreenshotScan } from '../services/screenshots';
import { saveScreenshotToPrototype } from '../services/screenshot-prototype';
import { applyRules, isBlocked, missingInRow, splitProblem } from '../domain/screenshot-review';
import { day, money } from '../domain/selectors';
import { extractCounterparty, loadTagRules, syncTagRulesFromServer, upsertTagRule, type TagRule } from '../domain/tag-rules';
import { transactionHistoryUrl } from '../domain/transaction-history';
import './screenshot-import.css';

type Failure = { code: string; message: string };

const MESSAGES: Record<string, string> = {
  OCR_UNAVAILABLE: 'Chưa đọc được ảnh lúc này. Bạn thử lại sau ít phút, hoặc ghi giao dịch bằng tay.',
  ACTION_NOT_ALLOWED: 'Bạn chưa đồng ý cho FinWeave đọc ảnh. Bật mục "Đọc ảnh hóa đơn" trong Quyền riêng tư rồi chọn lại ảnh.',
  SCREENSHOT_POSSIBLE_DUPLICATE: 'Sổ đã có giao dịch cùng số tiền, gần cùng ngày trong tài khoản này. Bạn xem lại; nếu đúng là hai giao dịch khác nhau thì đánh dấu ô bên dưới rồi lưu.',
  SCREENSHOT_REVIEW_REQUIRED: 'Có giao dịch trên ảnh không thành công nên không ghi được. Bỏ chọn dòng đó rồi lưu lại.',
  SCREENSHOT_ACCOUNT_MISMATCH: 'Ngân hàng hoặc số tài khoản trên ảnh khác với những lần trước của tài khoản này. Nếu chọn nhầm tài khoản, bấm "Quét ảnh khác" để chọn lại. Nếu đúng rồi thì đánh dấu ô bên dưới rồi lưu.',
  VERSION_CONFLICT: 'Dữ liệu vừa thay đổi ở nơi khác và đã được tải lại. Bấm lưu lần nữa.',
  PREVIEW_EXPIRED: 'Ảnh này đọc đã quá 24 giờ. Bạn chọn lại ảnh nhé.',
};
const CAN_RETRY = new Set(['OCR_UNAVAILABLE', 'OFFLINE', 'OUTCOME_UNKNOWN', 'SERVICE_UNAVAILABLE']);
const SAMPLES = [
  { name: 'TPBank', file: 'tpbank-sample.jpg', kind: 'bank' },
  { name: 'ZaloPay', file: 'zalopay-sample.jpg', kind: 'wallet' },
  { name: 'Hóa đơn FujiMart', file: 'fujimart-sample.jpg', kind: 'bank' },
];
const ACCOUNT_KIND: Record<string, string> = { bank: 'Ngân hàng', wallet: 'Ví điện tử' };

function toFailure(error: unknown): Failure {
  const { code = '', message = '' } = error as { code?: string; message?: string };
  return { code, message: MESSAGES[code] ?? (code === 'VALIDATION' && message === code ? 'Bạn kiểm tra lại số tiền, ngày và nội dung của các giao dịch.' : message) };
}

export function ScreenshotImport() {
  const { store, masked, generation, perform, setToast } = useApp();
  const { openAction } = useView();
  const client = useQueryClient();

  const [account, setAccount] = useState('');
  const [activity, setActivity] = useState<'idle' | 'scanning' | 'saving'>('idle');
  const [failure, setFailure] = useState<Failure | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [image, setImage] = useState('');
  const [scan, setScan] = useState<ScreenshotScan | null>(null);
  const [rows, setRows] = useState<ScreenshotRow[]>([]);
  const [items, setItems] = useState<ScreenshotItem[]>([]);
  const [split, setSplit] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [asked, setAsked] = useState({ similar: false, account: false });
  const [confirmed, setConfirmed] = useState({ similar: false, account: false });
  const [result, setResult] = useState<ScreenshotResult | null>(null);
  const [rules, setRules] = useState<TagRule[]>(() => loadTagRules());
  const [dragOver, setDragOver] = useState(false);

  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const feedback = useRef<HTMLDivElement>(null);
  const controller = useRef<AbortController | null>(null);
  // Giữ nguyên yêu cầu lưu khi chưa rõ kết quả, để bấm lại không ghi hai lần.
  const pending = useRef<{ input: ReturnType<typeof saveInput>; key: string; version: number } | null>(null);

  const accounts = store?.accounts.filter((a) => !a.archived) ?? [];
  const busy = activity !== 'idle';

  const reset = () => {
    controller.current?.abort();
    controller.current = null;
    pending.current = null;
    setActivity('idle');
    setFailure(null);
    setFile(null);
    setImage('');
    setScan(null);
    setRows([]);
    setItems([]);
    setSplit(false);
    setSelected([]);
    setAsked({ similar: false, account: false });
    setConfirmed({ similar: false, account: false });
    setResult(null);
  };

  useEffect(() => {
    let alive = true;
    void syncTagRulesFromServer().then((synced) => { if (alive && synced) setRules(synced); });
    return () => { alive = false; controller.current?.abort(); };
  }, []);
  useEffect(reset, [generation]);
  useEffect(() => () => { if (image) URL.revokeObjectURL(image); }, [image]);
  useEffect(() => {
    if (!accounts.some((a) => a.id === account)) setAccount(accounts[0]?.id || '');
  }, [account, accounts]);
  useEffect(() => {
    if (!failure && !result) return;
    feedback.current?.scrollIntoView({ block: 'nearest' });
    feedback.current?.focus({ preventScroll: true });
  }, [failure, result]);

  if (!store) return null;
  const today = day(store.clock);
  const target = accounts.find((a) => a.id === (scan?.accountId || account));
  const earliest = target?.date && target.date > store.tracking ? target.date : store.tracking;
  const chosen = rows.filter((r) => selected.includes(r.index));
  const numberOf = (row: ScreenshotRow) => rows.indexOf(row) + 1;
  const incomplete = chosen.flatMap((r) => { const missing = missingInRow(r); return missing ? [`Giao dịch ${numberOf(r)}: ${missing}.`] : []; });
  const splitting = split && rows.length === 1 && !splitProblem(items, rows[0]!.amount);
  const saveCount = splitting ? items.length : chosen.length;
  const locked = busy || !!pending.current;

  const refresh = () => client.invalidateQueries({ queryKey: ['fw'] });

  const choose = async (picked?: File, accountId = account) => {
    if (!picked || busy) return;
    reset();
    setAccount(accountId);
    setFile(picked);
    setImage(URL.createObjectURL(picked));
    setActivity('scanning');
    const { signal } = (controller.current = new AbortController());
    try {
      const value = await scanScreenshot(accountId, picked, signal, { startDate: store.tracking, endDate: today });
      if (signal.aborted) return;
      const known = loadTagRules();
      const read = applyRules(value.rows, known, value.items);
      setRules(known);
      setScan(value);
      setRows(read);
      setItems(value.items ?? []);
      setSelected(read.filter((r) => !isBlocked(r)).map((r) => r.index));
    } catch (e) {
      if (!signal.aborted) setFailure(toFailure(e));
    } finally {
      if (!signal.aborted) setActivity('idle');
    }
  };

  const trySample = async (sample: (typeof SAMPLES)[number]) => {
    const response = await fetch('/samples/' + sample.file);
    await choose(new File([await response.blob()], sample.file, { type: 'image/jpeg' }), accounts.find((a) => a.kind === sample.kind)?.id ?? account);
  };

  const save = async () => {
    if (!scan || busy) return;
    const outside = chosen.find((r) => screenshotDateError(r.date, earliest, today));
    if (outside) {
      setFailure({ code: '', message: `Giao dịch ${numberOf(outside)}: ${screenshotDateError(outside.date, earliest, today)}` });
      return;
    }
    setFailure(null);
    setActivity('saving');
    const { signal } = (controller.current = new AbortController());
    const options = { items, split: splitting, confirmSimilar: confirmed.similar, confirmAccount: confirmed.account };
    try {
      let saved: ScreenshotResult;
      if (dataMode === 'synthetic_mock') {
        saved = await saveScreenshotToPrototype(store, perform, scan, chosen, options);
      } else {
        pending.current ??= { input: saveInput(scan, chosen, options), key: crypto.randomUUID(), version: store.version };
        saved = await saveScreenshot(pending.current.input, pending.current.key, pending.current.version, signal);
      }
      if (signal.aborted) return;
      pending.current = null;
      setResult(saved);
      setToast(`Đã lưu ${saved.saved.length} giao dịch.`);
      await refresh().catch(() => {});
    } catch (e) {
      if (signal.aborted) return;
      const error = e as { code?: string; status?: number; outcome?: string };
      if (error.status && error.status >= 400 && error.status < 500 && error.outcome !== 'unknown' && error.outcome !== 'committed') pending.current = null;
      if (error.code === 'SCREENSHOT_POSSIBLE_DUPLICATE') setAsked((old) => ({ ...old, similar: true }));
      if (error.code === 'SCREENSHOT_ACCOUNT_MISMATCH') setAsked((old) => ({ ...old, account: true }));
      if (error.code === 'VERSION_CONFLICT') await refresh();
      setFailure(toFailure(e));
    } finally {
      if (!signal.aborted) setActivity('idle');
    }
  };

  const changeRow = (index: number, change: Partial<ScreenshotRow>) => {
    if (!pending.current) setRows((old) => old.map((r) => (r.index === index ? { ...r, ...change } : r)));
  };
  const changeItem = (lineNo: number, change: Partial<ScreenshotItem>) => {
    if (!pending.current) setItems((old) => old.map((i) => (i.lineNo === lineNo ? { ...i, ...change } : i)));
  };
  const remember = (row: ScreenshotRow) => {
    const pattern = row.counterparty || extractCounterparty(row.description);
    setRules(upsertTagRule(rules, { pattern, category: row.category || 'Chưa phân loại', customTag: row.customTag || pattern, kind: row.kind === 'unknown' ? 'any' : row.kind, matchField: 'counterparty', autoConfirm: true }));
  };

  const failureBox = failure && (
    <div ref={feedback} tabIndex={-1} role="alert" className="notice error stack">
      <p>{failure.message}</p>
      {!scan && (
        <div className="row">
          {file && CAN_RETRY.has(failure.code) && <Button onClick={() => void choose(file)}>Thử lại ảnh này</Button>}
          {failure.code === 'ACTION_NOT_ALLOWED' && <Link className="btn" to="/privacy-center">Mở Quyền riêng tư</Link>}
          <Button onClick={() => openAction('event')}>Ghi bằng tay</Button>
        </div>
      )}
    </div>
  );

  return (
    <section className="card stack screenshot-import" id="screenshot-import" aria-busy={busy}>
      <div>
        <h2>Nhập giao dịch từ ảnh</h2>
        <p className="muted">Chọn ảnh lịch sử giao dịch hoặc hóa đơn. FinWeave chép lại, bạn kiểm tra rồi mới lưu vào sổ.</p>
      </div>

      {masked ? (
        <div className="notice">Bật hiển thị nội dung để nhập ảnh giao dịch.</div>
      ) : (
        <>
          {!accounts.length && (
            <div className="notice info stack" role="status" id="screenshot-account-help">
              <strong>Thêm tài khoản tiền để bắt đầu quét ảnh</strong>
              <p>Tạo tài khoản ngân hàng, ví điện tử hoặc tiền mặt để ghi các giao dịch đọc từ ảnh. Số dư đầu kỳ mặc định là 0 đồng, bạn có thể khai báo theo số dư thực tế của mình.</p>
              <Button variant="primary" onClick={() => openAction('account')}>Thêm tài khoản tiền</Button>
            </div>
          )}

          {!scan && (
            <>
              <div className="screenshot-account">
                <div className="field">
                  <label htmlFor="screenshot-account">Ghi vào tài khoản</label>
                  <select id="screenshot-account" value={account} disabled={busy || !accounts.length} aria-describedby={accounts.length ? undefined : 'screenshot-account-help'} onChange={(e) => { reset(); setAccount(e.target.value); }}>
                    {!accounts.length && <option value="">Chưa có tài khoản tiền</option>}
                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({ACCOUNT_KIND[a.kind] ?? 'Tiền mặt'})</option>)}
                  </select>
                </div>
                {!!accounts.length && <Button onClick={() => openAction('account')} disabled={busy}>Thêm tài khoản tiền</Button>}
              </div>

              <div
                className={`screenshot-drop${dragOver ? ' is-over' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(!busy && !!account); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => { e.preventDefault(); setDragOver(false); if (account) void choose(e.dataTransfer.files[0]); }}
              >
                {busy ? (
                  <div role="status" className="screenshot-reading">
                    <img src={image} alt="Ảnh đang đọc" />
                    <p><Loader2 size={18} className="screenshot-spinner" aria-hidden="true" /> <strong>Đang đọc ảnh…</strong><br /><span className="small muted">Có thể mất đến một phút. Bạn giữ trang này mở nhé.</span></p>
                  </div>
                ) : (
                  <>
                    <ImageUp size={28} aria-hidden="true" />
                    <div className="row">
                      <Button variant="primary" onClick={() => fileInput.current?.click()} disabled={!account}><Upload size={17} /> Chọn ảnh giao dịch</Button>
                      <Button onClick={() => cameraInput.current?.click()} disabled={!account}><Camera size={17} /> Chụp ảnh</Button>
                    </div>
                    <p className="small muted">Ảnh PNG, JPG hoặc WebP, tối đa 10 MB, 20 ảnh mỗi ngày. Ảnh được gửi qua OpenRouter tới Google Gemini để đọc, FinWeave không lưu ảnh.</p>
                    {dataMode === 'synthetic_mock' && (
                      <div className="ocr-quick-presets row">
                        <span className="small muted">Ảnh mẫu:</span>
                        {SAMPLES.map((s) => <button key={s.name} type="button" className="chip" disabled={!account} onClick={() => void trySample(s)}>{s.name}</button>)}
                      </div>
                    )}
                  </>
                )}
              </div>
              {failureBox}
            </>
          )}

          <input ref={fileInput} hidden aria-label="Tệp ảnh giao dịch" type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ''; }} />
          <input ref={cameraInput} hidden aria-label="Máy ảnh giao dịch" type="file" accept="image/*" capture="environment" onChange={(e) => { void choose(e.target.files?.[0]); e.target.value = ''; }} />

          {scan && !result && (
            <div className="screenshot-columns">
              <img className="screenshot-preview" src={image} alt="Ảnh giao dịch vừa chọn" />
              <div className="stack">
                <div>
                  <h3>{rows.length} giao dịch tìm thấy</h3>
                  <p className="small muted">So với ảnh rồi lưu vào {target?.name ?? 'tài khoản'}. Dòng nào không muốn ghi thì bỏ chọn.</p>
                </div>
                {scan.notes?.map((note) => <p key={note} className="notice">{note}</p>)}
                {rows.map((row, n) => (
                  <ScreenshotRowCard
                    key={row.index}
                    row={row}
                    number={n + 1}
                    selected={selected.includes(row.index)}
                    disabled={locked}
                    dateError={screenshotDateError(row.date, earliest, today)}
                    onSelect={(on) => setSelected((old) => (on ? [...old, row.index] : old.filter((i) => i !== row.index)))}
                    onChange={(change) => changeRow(row.index, change)}
                    onRemember={() => remember(row)}
                  />
                ))}
                {rows.length === 1 && items.length > 0 && (
                  <ReceiptLineItemsPanel items={items} total={rows[0]!.amount} split={split} disabled={locked} onSplit={setSplit} onChange={changeItem} />
                )}

                {failureBox}
                {asked.similar && (
                  <label className="screenshot-check">
                    <input type="checkbox" checked={confirmed.similar} disabled={locked} onChange={(e) => setConfirmed((old) => ({ ...old, similar: e.target.checked }))} />
                    <span>Tôi đã xem lại, đây là giao dịch khác. Vẫn ghi thêm.</span>
                  </label>
                )}
                {asked.account && (
                  <label className="screenshot-check">
                    <input type="checkbox" checked={confirmed.account} disabled={locked} onChange={(e) => setConfirmed((old) => ({ ...old, account: e.target.checked }))} />
                    <span>Đúng là tài khoản {target?.name}. Vẫn ghi vào đây.</span>
                  </label>
                )}
                {!!incomplete.length && <p className="small" role="status">Chưa lưu được. {incomplete.join(' ')} Hoặc bỏ chọn dòng đó.</p>}
                <div className="row">
                  <Button
                    variant="primary"
                    onClick={() => void save()}
                    disabled={busy || !chosen.length || !!incomplete.length || (asked.similar && !confirmed.similar) || (asked.account && !confirmed.account)}
                  >
                    {activity === 'saving' ? `Đang lưu ${saveCount} giao dịch…` : pending.current ? 'Thử lại yêu cầu lưu' : `Xác nhận và lưu ${saveCount} giao dịch`}
                  </Button>
                  <Button onClick={reset} disabled={locked}>Quét ảnh khác</Button>
                </div>
              </div>
            </div>
          )}

          {scan && result && (
            <div ref={feedback} tabIndex={-1} role="status" className="notice screenshot-success stack">
              <p className="row"><CheckCircle2 size={20} aria-hidden="true" /> <strong>Đã lưu {result.saved.length} giao dịch vào {target?.name ?? 'sổ'}</strong></p>
              <SavedList result={result} rows={rows} items={splitting ? items : []} />
              <div className="row">
                <Link className="btn primary" to={transactionHistoryUrl(store, scan.accountId)}>Xem giao dịch đã ghi</Link>
                <Button onClick={reset}>Quét ảnh khác</Button>
              </div>
            </div>
          )}

          <TagRuleManager rules={rules} onChange={(next) => { setRules(next); setRows((old) => applyRules(old, next, items)); }} />
        </>
      )}
    </section>
  );
}

/** Liệt kê ngay những gì vừa ghi, kể cả giao dịch của tháng khác tháng đang xem. */
function SavedList({ result, rows, items }: { result: ScreenshotResult; rows: ScreenshotRow[]; items: ScreenshotItem[] }) {
  const line = (index: number) => rows.find((r) => r.index === index)!;
  const dated = (row: ScreenshotRow) => row.date.split('-').reverse().join('/');
  return (
    <>
      <ul className="screenshot-saved">
        {result.saved.map(({ index, eventId }, n) => {
          const row = line(index);
          const item = items[n];
          return (
            <li key={eventId}>
              <span>{dated(row)} · {item?.name ?? row.description}</span>
              <strong>{row.kind === 'income' ? '+' : '−'}{money(item?.amount ?? row.amount)}</strong>
            </li>
          );
        })}
      </ul>
      {!!result.duplicates.length && (
        <p className="small">Bỏ qua {result.duplicates.length} giao dịch đã có trong sổ: {result.duplicates.map(({ index }) => `${dated(line(index))} ${money(line(index).amount)}`).join('; ')}.</p>
      )}
    </>
  );
}
