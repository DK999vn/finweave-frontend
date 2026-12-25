import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useQuery } from '@tanstack/react-query';
import { Upload } from 'lucide-react';
import { useApp, MoneyValue } from '../app/context';
import { useView } from '../app/view';
import { dataMode, queryOptions, services } from '../services/api';
import { IMPORT_LIMIT, IMPORT_MAX_BYTES, importCommandData, previewCsv, type CsvPreview } from '../services/import-csv';
import { Badge, Button, Evidence } from '../components/ui';
import { csvCells } from '../domain/import';
import { IMPORT_COLUMNS, type ChosenColumns } from '../domain/import-view';
import './import-wizard.css';

const demo = dataMode === 'synthetic_mock';
const STATUS = { valid: { label: 'Nhập được', tone: '' }, duplicate: { label: 'Nghi trùng', tone: 'warning' }, invalid: { label: 'Chưa nhập được', tone: 'error' } } as const;

export function ImportWizard() {
  const { store, masked, generation } = useApp(), { setAction } = useView();
  const [csv, setCsv] = useState<string | null>(null), [fileName, setFileName] = useState(''), [account, setAccount] = useState('');
  const [chosen, setChosen] = useState<ChosenColumns>({}), [preview, setPreview] = useState<CsvPreview | null>(null), [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState('');
  const lock = useRef(false), epoch = useRef(0);
  // Mẫu chỉ dùng ở bản giả lập; trên sổ thật ô này để trống để không ai nhập nhầm giao dịch mẫu.
  const template = useQuery({ queryKey: ['fw', '1.1.0', 'W-DEMO', 'importTemplate'], queryFn: async ({ signal }) => (await services.getImportTemplate({}, queryOptions(signal))).data, enabled: demo });
  const text = csv ?? template.data?.csv ?? '';
  let headers: string[] = [];
  try { headers = csvCells(text.replace(/^\uFEFF/, ''))[0] ?? []; } catch { /* báo lỗi khi bấm Xem trước */ }

  const accounts = store?.accounts.filter((a) => !a.archived && a.kind !== 'cash') ?? [];
  const reset = () => { epoch.current++; setPreview(null); setSelected([]); };
  const change = (next: string | null, name = '') => { setCsv(next); setFileName(name); setError(''); setDone(''); reset(); };
  useEffect(() => { reset(); }, [store?.version]);
  useEffect(() => { change(null); setChosen({}); }, [generation]);
  useEffect(() => { if (!accounts.some((a) => a.id === account)) { setAccount(accounts[0]?.id ?? ''); reset(); } }, [store?.accounts, account]);
  if (!store) return null;

  const run = async () => {
    if (lock.current) return;
    lock.current = true;
    const started = epoch.current;
    setBusy(true); setError(''); setDone('');
    try {
      const next = await previewCsv({ store, accountId: account, csv: text, fileName, chosen });
      if (started !== epoch.current) return;
      setPreview(next);
      setSelected(next.rows.filter((r) => r.status === 'valid').slice(0, IMPORT_LIMIT).map((r) => r.id));
    } catch (e) {
      if (started === epoch.current) setError((e as Error).message);
    } finally { setBusy(false); lock.current = false; }
  };
  const pickFile = async (file?: File) => {
    if (!file) return;
    if (file.size > IMPORT_MAX_BYTES) { setError('File lớn hơn 64 KB. Tách file thành nhiều phần rồi nhập từng phần.'); return; }
    change(await file.text(), file.name);
  };
  const confirm = () => {
    if (!preview) return;
    const name = accounts.find((a) => a.id === preview.accountId)?.name ?? '', count = selected.length;
    setAction({ kind: 'import', skipForm: true, title: `Nhập ${count} giao dịch vào ${name}`, description: 'Xem số tiền thay đổi thế nào. Chỉ khi bạn bấm Xác nhận, các giao dịch này mới được ghi vào sổ.', data: importCommandData(preview, selected), fields: [], onDone: () => { change(null); setDone(`Đã nhập ${count} giao dịch vào ${name}.`); } });
  };
  const count = (status: keyof typeof STATUS) => preview?.rows.filter((r) => r.status === status).length ?? 0;

  return <section className="card stack" id="import">
    <div className="card-head" style={{ marginBottom: 0 }}><div><h2>Nhập sao kê CSV</h2><p className="small muted">Chọn file .csv tải từ ngân hàng hoặc ví. Mỗi lần nhập tối đa {IMPORT_LIMIT} giao dịch, file không quá 64 KB.</p></div><Upload size={22} aria-hidden="true" /></div>
    {masked ? <div className="notice">Đang ẩn số liệu. Bật hiển thị để xem và nhập file.</div> : !accounts.length ? <div className="notice">Chưa có tài khoản ngân hàng hoặc ví nào. Thêm tài khoản trước rồi quay lại nhập file.</div> : <>
      {done && <div className="notice info" role="status">{done} <Link to="/transactions">Xem trong Sổ giao dịch</Link></div>}
      <div className="form-grid">
        <div className="field"><label htmlFor="import-account">Tài khoản nhận giao dịch</label><select id="import-account" value={account} onChange={(e) => { setAccount(e.target.value); setDone(''); reset(); }}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
        <div className="field"><label htmlFor="csv-file">Chọn file CSV</label><input id="csv-file" type="file" accept=".csv,text/csv" onChange={(e) => { void pickFile(e.target.files?.[0]); e.target.value = ''; }} />{fileName && <span className="meta muted break">Đang dùng: {fileName}</span>}</div>
        <div className="field wide"><label htmlFor="csv-content">Hoặc dán nội dung CSV</label><textarea id="csv-content" rows={6} spellCheck={false} disabled={demo && template.isPending} value={text} placeholder={'Ngày,Số tiền,Nội dung,Mã giao dịch\n2026-12-02,-250000,Tiền điện,GD001\n2026-12-05,500000,Hoàn tiền,GD002'} onChange={(e) => change(e.target.value)} /></div>
      </div>
      <details className="chart-table"><summary>Ghép cột (chỉ cần khi file đặt tên cột khác)</summary><div className="form-grid">
        {IMPORT_COLUMNS.map(({ key, label }) => <div className="field" key={key}><label htmlFor={'map-' + key}>{label}</label><select id={'map-' + key} value={chosen[key] ?? ''} onChange={(e) => { setChosen({ ...chosen, [key]: e.target.value }); reset(); }}><option value="">Tự nhận</option>{headers.map((h, i) => <option key={i} value={h}>{h}</option>)}</select></div>)}
        <div className="field"><label htmlFor="map-dateFormat">Kiểu ngày</label><select id="map-dateFormat" value={chosen.dateFormat ?? ''} onChange={(e) => { setChosen({ ...chosen, dateFormat: e.target.value }); reset(); }}><option value="">Tự nhận</option><option value="yyyy-MM-dd">năm-tháng-ngày (2026-12-25)</option><option value="dd/MM/yyyy">ngày/tháng/năm (25/12/2026)</option></select></div>
      </div></details>
      <div className="row"><Button variant="primary" onClick={run} disabled={busy || !text.trim() || !account}>{busy ? 'Đang đọc file…' : 'Xem trước'}</Button>{demo && <Button disabled={template.isPending} onClick={() => { change(template.data?.csv ?? ''); setChosen({}); }}>Dùng file mẫu</Button>}</div>
      {error && <div className="notice error" role="alert">{error}</div>}
      {preview && <>
        <Evidence>File có {preview.rows.length} dòng: {count('valid')} nhập được, {count('duplicate')} nghi trùng, {count('invalid')} chưa nhập được. Chưa có gì được ghi vào sổ.</Evidence>
        {count('valid') > IMPORT_LIMIT && <p className="notice">Mỗi lần nhập tối đa {IMPORT_LIMIT} giao dịch. Nhập xong lượt này, chọn lại file để nhập tiếp; các dòng đã nhập sẽ được nhận ra và bỏ qua.</p>}
        <ul className="import-rows" aria-label="Các dòng trong file">{preview.rows.map((r) => <li key={r.id} data-status={r.status}>
          <label className="table-check"><input type="checkbox" aria-label={`Chọn dòng ${r.index}: ${r.title}`} disabled={r.status !== 'valid' || (!selected.includes(r.id) && selected.length >= IMPORT_LIMIT)} checked={selected.includes(r.id)} onChange={(e) => setSelected(e.target.checked ? [...selected, r.id] : selected.filter((x) => x !== r.id))} /></label>
          <div className="import-row-text"><strong className="break">{r.title}</strong><p className="meta muted">Dòng {r.index}{r.date && ` · ${r.date}`}{r.money && ` · ${r.money.kind === 'income' ? 'Tiền vào' : 'Tiền ra'}`}</p>{r.note && <p className="small">{r.note}</p>}</div>
          <div className="import-row-side">{r.money && <span className="num"><MoneyValue value={r.money.amount} /></span>}<Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge></div>
        </li>)}</ul>
        <div className="row"><Button onClick={() => { reset(); setError(''); }}>Hủy xem trước</Button><Button variant="primary" onClick={confirm} disabled={!selected.length || busy}>{selected.length ? `Nhập ${selected.length} giao dịch` : 'Chưa chọn dòng nào'}</Button></div>
      </>}
    </>}
  </section>;
}
