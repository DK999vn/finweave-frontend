import { useState } from 'react';
import type { Holding, Command } from '../domain/model';
import { useApp, MoneyValue } from '../app/context';
import { useOperational } from '../app/operational-context';
import { readPresentation, previewAction, executeAction } from '../services/presentation';
import { Button, Modal } from '../components/ui';
import { MoneyInput } from '../components/MoneyInput';
import { day, D } from '../domain/selectors';

export function GoldValuation({ holding, onClose }: { holding: Holding; onClose: () => void }) {
    const { store, setToast } = useApp(), op = useOperational();
    const parts = holding.catalogId?.startsWith('gold-') ? holding.catalogId.split('-') : undefined;
    const [brand, setBrand] = useState(parts?.[1]?.toUpperCase() ?? ''), [product, setProduct] = useState(parts?.[2] ?? 'ring'), [zone, setZone] = useState(holding.quotes.filter(q => q.source.startsWith('pnj-official-')).sort((a, b) => Date.parse(b.date) - Date.parse(a.date))[0]?.source.slice(13) || '00');
    const [price, setPrice] = useState(''), [at, setAt] = useState(store?.clock ?? ''), [source, setSource] = useState(''), [providerSource, setProviderSource] = useState('manual-owner'), [busy, setBusy] = useState(false), [error, setError] = useState('');
    const reset = () => { setPrice(''); setSource(''); setProviderSource('manual-owner'); setError(''); };
    const automatic = brand === 'BTMC' || brand === 'PNJ' && product === 'ring';
    const fetchPrice = async () => { setBusy(true); setError(''); try { const apiBase = ((typeof import.meta !== 'undefined' ? (import.meta as any).env?.VITE_API_URL : '') || '').replace(/\/$/, ''); const r = await fetch(`${apiBase}/v2/market/gold?brand=` + brand + '&product=' + product + '&zone=' + zone); if (!r.ok) throw Error(`Chưa lấy được bảng giá ${brand}. Bạn có thể nhập giá mua vào đang niêm yết.`); const q = await r.json(); setPrice(q.price); setAt(q.at); setSource(q.source); setProviderSource(q.sourceId || 'manual-owner'); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
    const save = async () => {
        if (!store || !brand || !/^\d+$/.test(price) || D(price).lte(0)) return; setBusy(true); setError(''); try {
            let current = await readPresentation(); const h = current.holdings.find(h => h.id === holding.id)!;
            const input = { existingId: h.id, kind: 'gold' as const, catalogId: 'gold-' + brand.toLowerCase() + '-' + product, quantity: h.quantity, date: h.date, cost: h.cost?.amount ?? null, profileConfirmed: true };
            if (h.catalogId !== input.catalogId) { const p = await op.execute('previewHolding', input); await op.execute('confirmHolding', { ...input, token: p.token }); }
            current = await readPresentation(); const command: Command = { kind: 'quote', data: { id: h.id, price, currency: 'VND', unit: 'chi', date: day(at), at, sourceId: providerSource, compatible: 'true' }, key: crypto.randomUUID(), version: current.version };
            await previewAction(command, current); await executeAction(command, current); await op.refresh(); setToast('Đã lưu loại vàng và giá mua vào. Giá trị vàng và tổng tài sản đã được tính lại.'); onClose();
        } catch (e) { setError((e as { code?: string }).code === 'UNIT_INCOMPATIBLE' ? 'Không lưu được báo giá do thông tin nguồn, đơn vị hoặc thời điểm chưa hợp lệ. Hãy kiểm tra ngày giá và thử lại.' : (e as Error).message); } finally { setBusy(false); }
    };
    return <Modal open onClose={onClose} lockClose={busy} title="Định giá vàng" description="Chọn đúng sản phẩm và thương hiệu. Dùng giá mua vào để ước tính số tiền có thể bán."><div className="stack">
        <p><strong>{holding.quantity} chỉ</strong> · Giá vốn <MoneyValue value={holding.cost?.amount ?? null} />. Số lượng và giá vốn được giữ nguyên.</p>
        <div className="form-grid"><div className="field"><label htmlFor="gv-product">Loại vàng</label><select id="gv-product" value={product} disabled={busy} onChange={e => { setProduct(e.target.value); reset(); }}><option value="ring">Nhẫn trơn 9999</option><option value="bar">Vàng miếng 9999</option></select></div>
            <div className="field"><label htmlFor="gv-brand">Thương hiệu</label><select id="gv-brand" value={brand} disabled={busy} onChange={e => { setBrand(e.target.value); reset(); }}><option value="">Chọn thương hiệu…</option>{['PNJ', 'SJC', 'DOJI', 'BTMC', 'OTHER'].map(b => <option key={b} value={b}>{b === 'OTHER' ? 'Thương hiệu khác / tiệm vàng' : b === 'BTMC' ? 'Bảo Tín Minh Châu' : b}</option>)}</select></div></div>
        {automatic ? <>{brand === 'PNJ' && <div className="field"><label htmlFor="gv-zone">Khu vực bảng giá PNJ</label><select id="gv-zone" value={zone} disabled={busy} onChange={e => { setZone(e.target.value); reset(); }}>{[['00', 'Hồ Chí Minh'], ['07', 'Cần Thơ'], ['11', 'Hà Nội'], ['13', 'Đà Nẵng'], ['14', 'Tây Nguyên'], ['21', 'Đông Nam Bộ']].map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></div>}<Button disabled={busy} onClick={() => void fetchPrice()}>Lấy giá mua vào {brand}</Button><a href={brand === 'BTMC' ? 'https://btmc.vn/' : 'https://www.pnj.com.vn/site/gia-vang'} target="_blank" rel="noreferrer">Xem bảng giá {brand} chính thức</a></> : brand && <p className="notice info">Chưa kết nối bảng giá tự động cho lựa chọn này. Nhập giá mua vào do thương hiệu hoặc tiệm vàng niêm yết. Không dùng giá mô phỏng để tính tài sản.</p>}
        <div className="field"><label htmlFor="gv-price">Giá mua vào mỗi chỉ (VND)</label><MoneyInput id="gv-price" value={price} disabled={busy || !brand} onValueChange={v => { setPrice(v); setSource('Giá mua vào do bạn xác nhận'); setProviderSource('manual-owner'); }} /></div>
        <div className="field"><label htmlFor="gv-at">Thời điểm bảng giá</label><input id="gv-at" type="datetime-local" disabled={busy} value={at ? new Date(Date.parse(at) + 7 * 3600000).toISOString().slice(0, 16) : ''} onChange={e => setAt(e.target.value ? e.target.value + ':00+07:00' : '')} /></div>
        {at && store && Date.parse(store.clock) - Date.parse(at) > 36 * 3600000 && <p className="notice warning">Đây là báo giá cũ. Giá trị tính theo báo giá này chỉ để tham khảo, chưa phản ánh giá thị trường hôm nay.</p>}
        {source && at && <p className="small muted">{source} · {new Date(at).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}. Giá sẽ được lưu khi bạn xác nhận.</p>}
        {price && /^\d+$/.test(price) && <div className="notice info"><p>Giá trị tham khảo = {holding.quantity} chỉ × <MoneyValue value={price} /> = <strong><MoneyValue value={D(holding.quantity).mul(price).toFixed(0)} /></strong></p><p>Lãi/lỗ so với giá vốn: <MoneyValue value={holding.cost ? D(holding.quantity).mul(price).minus(holding.cost.amount).toFixed(0) : null} /></p><p className="small">Giá trị này được cộng vào tổng tài sản sau khi lưu. Giá thu mua thực tế phụ thuộc kiểm định và chính sách cửa hàng.</p></div>}
        {error && <div className="notice error" role="alert">{error}</div>}<div className="dialog-footer"><Button onClick={onClose} disabled={busy}>Hủy</Button><Button variant="primary" disabled={busy || !brand || !price || !at} onClick={() => void save()}>{busy ? 'Đang xử lý…' : 'Lưu định giá vàng'}</Button></div>
    </div></Modal>;
}
