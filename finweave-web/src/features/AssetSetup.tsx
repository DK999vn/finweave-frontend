import type {Holding} from '../domain/model';
import {readPresentation} from '../services/presentation';
import {GoldValuation} from './GoldValuation';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw, TrendingUp, Coins, CheckCircle2 } from 'lucide-react';
import { Button, Modal, Badge } from '../components/ui';
import { MoneyInput } from '../components/MoneyInput';
import { useApp, PrivateText } from '../app/context';
import { useView } from '../app/view';
import { useOperational } from '../app/operational-context';
import { operational } from '../services/operational';
import type { OpInput, OpOutput } from '../contracts/operational';
import { fmtDate } from '../domain/selectors';
import './operational.css';
export function AssetSetup({ onClose, holdingId }: {
    onClose: () => void;
    holdingId?: string;
}) {
    const { store, masked } = useApp(), op = useOperational();
    const existing = store?.holdings.find(h => h.id === holdingId);
    const [kind, setKind] = useState<'stock' | 'gold'>(existing?.kind ?? 'stock'), [search, setSearch] = useState(''), [catalogId, setCatalog] = useState(''), [quantity, setQuantity] = useState(existing?.quantity ?? ''), [cost, setCost] = useState(existing?.cost?.amount ?? ''), [date, setDate] = useState(existing?.date ?? store?.clock.slice(0, 10) ?? ''), [confirmed, setConfirmed] = useState(false), [error, setError] = useState('');
    const [goldBrand,setGoldBrand]=useState('');const [createdGold,setCreatedGold]=useState<Holding>();
    const [preview, setPreview] = useState<{
        result: OpOutput<'previewHolding'>;
        input: OpInput<'previewHolding'>;
    } | null>(null);
    const instruments = useQuery({ queryKey: ['fw', '2.0.0', 'instruments', search], queryFn: ({ signal }) => operational('searchInstruments', { query: search }, { signal }) });
    const gold = useQuery({ queryKey: ['fw', '2.0.0', 'gold-profiles'], queryFn: ({ signal }) => operational('getGoldProfiles', {}, { signal }) });
    useEffect(() => { setCatalog(''); setConfirmed(false); setPreview(null); if (kind === 'gold' && !existing) {
        try {
            const id = sessionStorage.getItem('fw:gold-profile');
            if (id) {
                setCatalog(id);
                setConfirmed(true);
            }
        }
        catch { }
    } }, [kind]);
    const input: OpInput<'previewHolding'> = { existingId: holdingId ?? null, kind, catalogId, quantity: quantity.replace(',', '.'), date, cost: cost || null, profileConfirmed: kind === 'stock' || confirmed };
    useEffect(() => { setPreview(null); setError(''); }, [kind, catalogId, quantity, date, cost, confirmed]);
    const submit = async () => { try {
        const result = await op.execute('previewHolding', input);
        setPreview({ result, input });
    }
    catch (e) {
        setError((e as Error).message.includes('[') ? 'Kiểm tra mã tài sản, số lượng lớn hơn 0, ngày và số tiền hợp lệ.' : (e as Error).message);
    } };
    if(createdGold)return <GoldValuation holding={createdGold} onClose={onClose}/>;
    if(existing?.kind==='gold')return <GoldValuation holding={existing} onClose={onClose}/>;
    return <Modal open onClose={onClose} title={existing ? 'Xác nhận mã / bảng giá tài sản' : 'Thêm tài sản'} description="Chọn tài sản và khai báo số lượng bạn đang sở hữu. Thao tác này không tạo giao dịch mua hoặc trừ tiền.">
  {masked ? <div className="notice">Bật hiển thị thông tin tài chính để nhập tài sản.</div> : <form className="stack" onSubmit={e => { e.preventDefault(); void submit(); }}>
   <div className="op-segment" role="group" aria-label="Loại tài sản">{(['stock', 'gold'] as const).map(k => <Button type="button" key={k} aria-pressed={kind === k} disabled={!!existing} onClick={() => setKind(k)}>{k === 'stock' ? <TrendingUp size={18}/> : <Coins size={18}/>} {k === 'stock' ? 'Cổ phiếu' : 'Vàng'}</Button>)}</div>
   <div className="notice info small">Hỗ trợ 40+ cổ phiếu VN30/HOSE/HNX &amp; cho phép gõ bất kỳ mã 3 ký tự nào (VD: ACB, DGC, CTR, PNJ) để thêm vào danh mục.</div>
   {kind === 'stock' ? <><div className="field"><label htmlFor="instrument-search">Tìm hoặc nhập mã cổ phiếu</label><input id="instrument-search" value={search} onChange={e => { setSearch(e.target.value.toUpperCase()); setCatalog(''); }} maxLength={30} placeholder="Gõ mã bất kỳ: FPT, VCB, ACB, DGC, PNJ..." autoComplete="off"/></div><div className="field"><label htmlFor="instrument-choice">Chọn đúng mã và sàn giao dịch ({instruments.data?.filter(i => i.supported).length ?? 0} mã khả dụng)</label><select id="instrument-choice" required value={catalogId} onChange={e => setCatalog(e.target.value)}><option value="">Chọn cổ phiếu…</option>{instruments.data?.map(i => <option key={i.id} value={i.id} disabled={!i.supported}>{i.symbol} · {i.exchange} · {i.name}{i.supported ? '' : ' · chưa hỗ trợ'}</option>)}</select>{instruments.isPending && <span role="status">Đang tìm mã…</span>}{instruments.error && <p role="alert">Không tải được danh mục. <Button type="button" onClick={() => void instruments.refetch()}>Thử lại</Button></p>}{instruments.data?.length === 0 && <p className="small muted">Nhập mã 3–5 chữ in hoa (VD: REE, GMD) để tự động nhận diện.</p>}<span className="small muted">Tiền tệ VND · Đơn vị cổ phiếu</span></div></> : <div className="stack"><div className="field"><label htmlFor="gold-brand">Thương hiệu vàng</label><select id="gold-brand" value={goldBrand} onChange={e=>{setGoldBrand(e.target.value);setCatalog('');setConfirmed(false);}}><option value="">Chọn thương hiệu…</option>{['PNJ','SJC','DOJI','BTMC','OTHER'].map(b=><option key={b} value={b}>{b==='OTHER'?'Thương hiệu khác / tiệm vàng':b==='BTMC'?'Bảo Tín Minh Châu':b}</option>)}</select></div><div className="field"><label htmlFor="gold-profile">Loại vàng & bảng giá</label><select id="gold-profile" required value={catalogId} onChange={e => { setCatalog(e.target.value); setConfirmed(false); }}><option value="">Chọn loại vàng…</option>{gold.data?.filter(p=>goldBrand&&p.id.startsWith('gold-'+goldBrand.toLowerCase()+'-')).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>{gold.error && <p role="alert">Không tải được loại vàng. <Button type="button" onClick={() => void gold.refetch()}>Thử lại</Button></p>}</div>{catalogId && <div className="notice info"><p className="small">{gold.data?.find(p => p.id === catalogId)?.source} · VND / chỉ. Dùng giá mua vào để tham khảo giá trị có thể bán.</p>{confirmed ? <p className="row small"><CheckCircle2 size={18}/>Đã xác nhận loại vàng <Button type="button" variant="ghost" onClick={() => setConfirmed(false)}>Đổi xác nhận</Button></p> : <Button type="button" onClick={() => { setConfirmed(true); try {
            sessionStorage.setItem('fw:gold-profile', catalogId);
        }
        catch { } }}>Xác nhận loại vàng này</Button>}</div>}</div>}
   <div className="form-grid"><div className="field"><label htmlFor="asset-quantity">{kind === 'stock' ? 'Số cổ phiếu' : 'Số chỉ vàng'} *</label><input id="asset-quantity" required inputMode="decimal" value={quantity} onChange={e => setQuantity(e.target.value)} disabled={!!existing || kind === 'gold' && !confirmed} placeholder={kind === 'stock' ? '100' : '1,5'}/></div><div className="field"><label htmlFor="asset-date">Ngày khai báo số lượng *</label><input id="asset-date" type="date" disabled={!!existing} required min={store?.tracking} max={store?.clock.slice(0, 10)} value={date} onChange={e => setDate(e.target.value)}/></div></div>
   <details><summary>Thêm giá vốn (tùy chọn)</summary><div className="field"><label htmlFor="asset-cost">Tổng giá vốn</label><MoneyInput id="asset-cost" disabled={!!existing} value={cost} onValueChange={setCost}/><p className="small muted">Giá vốn giúp theo dõi chênh lệch định giá; không tạo khoản chi mới.</p></div></details>
   {preview && <section className="notice info stack"><strong>{preview.result.name}</strong><p>{preview.input.quantity} {preview.result.unit} · khai báo ngày {fmtDate(date)}</p><p className="small">Giá trị cần giá tương thích với mã hoặc bảng giá đã chọn. Cập nhật giá sau khi xác nhận; lịch sử và số lượng được giữ.</p></section>}
   {(error || op.actionError) && <div role="alert" className="notice error">{error || op.actionError}</div>}
   <div className="dialog-footer"><Button type="button" onClick={onClose}>Hủy</Button>{preview ? <Button type="button" variant="primary" disabled={op.busy || preview.result.version !== store?.version || Date.parse(preview.result.expiresAt) <= Date.now()} onClick={async () => { try {
            await op.execute('confirmHolding', { ...preview.input, token: preview.result.token });
            onClose();
        }
        catch (e) {
            setError((e as Error).message);
        } }}>{op.busy ? 'Đang lưu…' : 'Xác nhận thêm tài sản'}</Button> : <Button type="submit" variant="primary" disabled={op.busy || !catalogId || !quantity || kind === 'gold' && !confirmed}>{op.busy ? 'Đang kiểm tra…' : 'Xem lại thông tin'}</Button>}</div>
   {preview && preview.result.version !== store?.version && <p className="notice" role="alert">Dữ liệu đã đổi. <Button type="button" onClick={() => void submit()}>Xem lại thông tin mới</Button></p>}
  </form>}
 </Modal>;
}
const jobLabels = { queued: 'Đang chờ', running: 'Đang cập nhật', succeeded: 'Đã cập nhật', partial: 'Cập nhật một phần', failed: 'Chưa cập nhật được', rate_limited: 'Cần chờ hạn mức' };
export function PriceRefresh() {
    const { store } = useApp(), { openAction } = useView(), op = useOperational(), job = op.state?.priceJobs.at(-1), pending = job && ['queued', 'running'].includes(job.status), cooldown = job?.retryAfter && Date.parse(job.retryAfter) > Date.now();
    const [error, setError] = useState(''), [, tick] = useState(0);
    useEffect(() => { if (!job?.retryAfter)
        return; const delay = Date.parse(job.retryAfter) - Date.now(); if (delay <= 0)
        return; const timer = setTimeout(() => tick(v => v + 1), delay + 50); return () => clearTimeout(timer); }, [job?.retryAfter]);
    return <section className="card op-price-panel"><div className="row between"><div><h2>Giá tài sản</h2><p className="small muted">{op.state?.dailyPriceSchedule ?? 'Đang tải lịch cập nhật…'}</p></div><Button disabled={op.busy || !!pending || !!cooldown || !store?.holdings.some(h => !h.archived)} onClick={async () => { try {
        setError('');
        await op.execute('requestPriceRefresh', { holdingIds: [] });
    }
    catch (e) {
        setError((e as Error).message);
    } }}><RefreshCw size={16} className={pending ? 'op-spin' : ''}/>{pending ? 'Đang cập nhật…' : 'Cập nhật giá'}</Button></div>{job && <div className="stack" style={{ marginTop: 16 }}><div className="row"><Badge tone={job.status === 'failed' ? 'error' : job.status === 'partial' ? 'warning' : ''}>{jobLabels[job.status]}</Badge><span className="meta muted">{job.coalesced ? 'Dùng chung tác vụ đang chạy · ' : ''}{job.id}</span></div>{job.fetchedAt && <p className="small muted">Lấy dữ liệu lúc {new Date(job.fetchedAt).toLocaleString('vi-VN')}{job.quoteAsOf ? ' · Giá có hiệu lực ' + new Date(job.quoteAsOf).toLocaleString('vi-VN') : ''}</p>}<details><summary>Kết quả theo tài sản</summary>{job.results.map(r => <div key={r.holdingId} className="list-row"><PrivateText>{store?.holdings.find(h => h.id === r.holdingId)?.name ?? r.holdingId}</PrivateText><span className="small muted">{r.reason}</span>{r.state !== 'updated' && <Button onClick={() => openAction('holding', r.holdingId)}>Xác nhận mã / bảng giá</Button>}</div>)}</details>{cooldown && !pending && <p className="meta muted">Có thể yêu cầu lại sau {new Date(job.retryAfter!).toLocaleTimeString('vi-VN')}.</p>}</div>}{error && <p className="notice error" role="alert">{error}</p>}</section>;
}
