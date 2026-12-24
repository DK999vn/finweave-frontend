import { Link } from 'react-router';
import { Smartphone, RefreshCw, FileUp, Coins, ArrowLeftRight } from 'lucide-react';
import { useApp, PrivateText } from '../app/context';
import { Badge } from '../components/ui';
import { Subtabs } from '../components/Subtabs';
import { dataTabs, Receipts, CoverageStrip } from './Devices';
import { ScreenshotImport } from './ScreenshotImport';
import { ImportWizard } from './ImportWizard';
import { ImportJobs } from './ImportJobs';
import { isStale } from '../domain/selectors';
import { isAutomatedTestEnv } from '../services/mock-auth';
export function DataLanding() {
    const { store } = useApp();
    if (!store)
        return null;
    if (!isAutomatedTestEnv()) {
        return (
            <div className="stack">
                <ScreenshotImport />
                <section className="grid two">
                    <article className="card stack fw-hover-lift">
                        <Coins size={28} />
                        <h2>Định giá Vàng PNJ/BTMC &amp; 42+ Cổ phiếu HOSE/HNX</h2>
                        <p className="small muted">Cập nhật trực tiếp giá vàng nhẫn/miếng PNJ &amp; BTMC và hơn 42 mã cổ phiếu Việt Nam từ VNDIRECT, đồng bộ thẳng vào tổng tài sản.</p>
                        <Link className="btn" to="/home/assets">Mở Bảng giá &amp; Danh mục</Link>
                    </article>
                    <article className="card stack fw-hover-lift">
                        <ArrowLeftRight size={28} />
                        <h2>Giao dịch và việc cần xem</h2>
                        <p className="small muted">Ghi thu chi vào bất kỳ tài khoản nào, hoặc xử lý các khoản lệch, nghi trùng và còn thiếu thông tin.</p>
                        <div className="row" style={{ gap: 8 }}>
                            <Link className="btn" to="/transactions">Xem và ghi giao dịch</Link>
                            <Link className="table-btn" to="/data/review">Việc cần bạn xem</Link>
                        </div>
                    </article>
                </section>
                <details className="card">
                    <summary>Nhập sao kê CSV (tùy chọn)</summary>
                    <div style={{ marginTop: 12 }}>
                        <ImportWizard />
                    </div>
                </details>
            </div>
        );
    }
    return <div className="stack"><CoverageStrip />
 <section className="grid three"><article className="card stack fw-hover-lift"><Smartphone size={28}/><h2>Thông báo Android (tùy chọn)</h2><p className="small muted">Chọn nguồn ngân hàng / ví và gắn đúng tài khoản. Xem trạng thái nhận, gửi, hàng đợi và kiểm tra dữ liệu.</p><Link className="btn" to="/data/android">Thiết lập tự động ghi nhận</Link><Link className="table-btn" to="/data/devices">Xem thiết bị &amp; lần đồng bộ</Link></article><article className="card stack fw-hover-lift"><RefreshCw size={28}/><h2>Giá cổ phiếu &amp; vàng</h2><p className="small muted">Cập nhật giá trực tiếp theo tác vụ. Giữ giá tốt gần nhất khi nguồn offline; không thay số lượng hoặc tiền mặt.</p><Link className="btn" to="/home/assets">Cập nhật &amp; theo dõi giá</Link></article><article className="card stack fw-hover-lift"><FileUp size={28}/><h2>Ảnh giao dịch &amp; CSV</h2><p className="small muted">Chụp hoặc chọn ảnh giao dịch TPBank/ZaloPay để đọc OCR và gắn nhãn đối tác tự động.</p><a href="#screenshot-import" className="btn">Nhập ảnh giao dịch</a><Link className="table-btn" to="/transactions">Ghi giao dịch thủ công</Link></article></section>
 <section className="card stack"><h2>Trạng thái nguồn</h2>{store.sources.map(s => <article className="list-row" key={s.id}><div><h3>{s.name}</h3><p className="small muted">Thành công gần nhất: {(s.lastSuccess?new Date(s.lastSuccess).toLocaleString('vi-VN'):'Chưa có')}</p>{s.error && <p className="small" role="alert">{s.error}</p>}</div><div className="row"><Badge tone={s.connection !== 'connected' || isStale(store.clock, s.lastSuccess, 48) ? 'warning' : ''}>{s.connection === 'revoked' ? 'Quyền đã thu hồi' : s.connection === 'disconnected' ? 'Đã ngắt' : isStale(store.clock, s.lastSuccess, 48) ? 'Cần làm mới' : 'Đang hoạt động'}</Badge><Link className="btn" to={'/data/sources/' + s.id}>Xem chi tiết</Link></div></article>)}<p className="small muted">Nguồn ngắt kết nối không đồng nghĩa với không phát sinh giao dịch.</p></section><ScreenshotImport/><Receipts /><section id="csv-import"><ImportWizard /></section><ImportJobs /><section className="card stack"><h2>Lịch sử nhập dữ liệu</h2>{store.imports.length ? store.imports.map(j => <div className="list-row" key={j.id}><div><strong>{j.id}</strong><p className="small muted"><PrivateText>{j.history.join(' · ')}</PrivateText></p></div><Badge>Đã xác nhận</Badge></div>) : <p className="small muted">Chưa xác nhận lô dữ liệu nào.</p>}</section>
 </div>;
}
