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
import { fmtDate, quantityLabel } from '../domain/selectors';
import { parseQuantity, quantityField, quantityIssue } from '../domain/quantity-input';
import './operational.css';
export function AssetSetup({ onClose, holdingId }: {
    onClose: () => void;
    holdingId?: string;
}) {
    const { store, masked } = useApp(), op = useOperational();
    const existing = store?.holdings.find(h => h.id === holdingId);
    const [kind, setKind] = useState<'stock' | 'gold'>(existing?.kind ?? 'stock'), [search, setSearch] = useState(''), [catalogId, setCatalog] = useState(''), [quantity, setQuantity] = useState(quantityField(existing?.quantity)), [cost, setCost] = useState(existing?.cost?.amount ?? ''), [date, setDate] = useState(existing?.date ?? store?.clock.slice(0, 10) ?? ''), [confirmed, setConfirmed] = useState(false), [error, setError] = useState('');
    const [goldBrand,setGoldBrand]=useState('');const [createdGold,setCreatedGold]=useState<Holding>();
    const [preview, setPreview] = useState<{
        result: OpOutput<'previewHolding'>;
        input: OpInput<'previewHolding'>;
    } | null>(null);
    const instruments = useQuery({ queryKey: ['fw', '2.0.0', 'instruments', search], queryFn: ({ signal }) => operational('searchInstruments', { query: search }, { signal }) });
    // 'manual-stock' là dòng kỹ thuật có sẵn trong danh mục, không phải một mã cổ phiếu.
    const listed = instruments.data?.filter(i => i.id !== 'manual-stock') ?? [];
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
    const input: OpInput<'previewHolding'> = { existingId: holdingId ?? null, kind, catalogId, quantity: parseQuantity(quantity) ?? quantity, date, cost: cost || null, profileConfirmed: kind === 'stock' || confirmed };
    useEffect(() => { setPreview(null); setError(''); }, [kind, catalogId, quantity, date, cost, confirmed]);
    const submit = async () => { const issue = quantityIssue(quantity); if (issue) { setError(issue); return; } try {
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
   <div className="notice info small">{kind === 'stock' ? 'Chọn đúng mã và sàn trong danh mục được hỗ trợ. Giá cổ phiếu lấy từ VNDIRECT, có ghi thời điểm.' : 'Chọn thương hiệu và loại vàng, rồi bấm "Xác nhận loại vàng này" để nhập số chỉ. 1 lượng = 10 chỉ.'}</div>
   {kind === 'stock' ? <><div className="field"><label htmlFor="instrument-search">Tìm hoặc nhập mã cổ phiếu</label><input id="instrument-search" value={search} onChange={e => { setSearch(e.target.value.toUpperCase()); setCatalog(''); }} maxLength={30} placeholder="Gõ mã bất kỳ: FPT, VCB, ACB, DGC, PNJ..." autoComplete="off"/></div><div className="field"><label htmlFor="instrument-choice">Chọn đúng mã và sàn giao dịch ({listed.filter(i => i.supported).length} mã khả dụng)</label><select id="instrument-choice" required value={catalogId} onChange={e => setCatalog(e.target.value)}><option value="">Chọn cổ phiếu…</option>{listed.map(i => <option key={i.id} value={i.id} disabled={!i.supported}>{i.symbol} · {i.exchange} · {i.name}{i.supported ? '' : ' · chưa hỗ trợ'}</option>)}</select>{instruments.isPending && <span role="status">Đang tìm mã…</span>}{instruments.error && <p role="alert">Không tải được danh mục. <Button type="button" onClick={() => void instruments.refetch()}>Thử lại</Button></p>}{instruments.data && listed.length === 0 && <p className="small muted">Chưa có mã phù hợp trong danh mục hỗ trợ. Giá của mã chưa hỗ trợ sẽ không được tự điền.</p>}<span className="small muted">Tiền tệ VND · Đơn vị cổ phiếu</span></div></> : <div className="stack"><div className="field"><label htmlFor="gold-brand">Thương hiệu vàng</label><select id="gold-brand" value={goldBrand} onChange={e=>{setGoldBrand(e.target.value);setCatalog('');setConfirmed(false);}}><option value="">Chọn thương hiệu…</option>{['PNJ','SJC','DOJI','BTMC','OTHER'].map(b=><option key={b} value={b}>{b==='OTHER'?'Thương hiệu khác / tiệm vàng':b==='BTMC'?'Bảo Tín Minh Châu':b}</option>)}</select></div><div className="field"><label htmlFor="gold-profile">Loại vàng & bảng giá</label><select id="gold-profile" required value={catalogId} onChange={e => { setCatalog(e.target.value); setConfirmed(false); }}><option value="">Chọn loại vàng…</option>{gold.data?.filter(p=>goldBrand&&p.id.startsWith('gold-'+goldBrand.toLowerCase()+'-')).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>{gold.error && <p role="alert">Không tải được loại vàng. <Button type="button" onClick={() => void gold.refetch()}>Thử lại</Button></p>}</div>{catalogId && <div className="notice info"><p className="small">{catalogId==='gold-pnj-ring'?'Giá mua vào lấy từ bảng giá PNJ':'Bạn tự nhập giá mua vào ở bước sau'}, tính theo ₫ / chỉ.</p>{confirmed ? <p className="row small"><CheckCircle2 size={18}/>Đã xác nhận loại vàng <Button type="button" variant="ghost" onClick={() => setConfirmed(false)}>Đổi xác nhận</Button></p> : <Button type="button" onClick={() => { setConfirmed(true); try {
            sessionStorage.setItem('fw:gold-profile', catalogId);
        }
        catch { } }}>Xác nhận loại vàng này</Button>}</div>}</div>}
   <div className="form-grid"><div className="field"><label htmlFor="asset-quantity">{kind === 'stock' ? 'Số cổ phiếu' : 'Số chỉ vàng'} *</label><input id="asset-quantity" required inputMode="decimal" value={quantity} onChange={e => setQuantity(e.target.value)} disabled={!!existing || kind === 'gold' && !confirmed} placeholder={kind === 'stock' ? '100' : '1,5'} aria-describedby={kind === 'gold' && !confirmed ? 'asset-quantity-hint' : undefined}/>{kind === 'gold' && !confirmed && !existing && <span id="asset-quantity-hint" className="meta muted">Xác nhận loại vàng ở trên thì ô này mới mở.</span>}</div><div className="field"><label htmlFor="asset-date">Ngày khai báo số lượng *</label><input id="asset-date" type="date" disabled={!!existing} required min={store?.tracking} max={store?.clock.slice(0, 10)} value={date} onChange={e => setDate(e.target.value)}/></div></div>
   <details><summary>Thêm giá vốn (tùy chọn)</summary><div className="field"><label htmlFor="asset-cost">Tổng giá vốn</label><MoneyInput id="asset-cost" disabled={!!existing} value={cost} onValueChange={setCost}/><p className="small muted">Giá vốn giúp theo dõi chênh lệch định giá; không tạo khoản chi mới.</p></div></details>
   {preview && <section className="notice info stack"><strong>{preview.result.name}</strong><p>{quantityLabel(preview.input.quantity)} {kind === 'gold' ? 'chỉ' : 'cổ phiếu'} · khai báo ngày {fmtDate(date)}</p><p className="small">Giá trị cần giá tương thích với mã hoặc bảng giá đã chọn. Cập nhật giá sau khi xác nhận; lịch sử và số lượng được giữ.</p></section>}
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
