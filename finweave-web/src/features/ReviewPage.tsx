// Trang "Kiểm tra dữ liệu": mọi việc cần bạn xem ở một chỗ (FR-DASH-02, FR-TXN-07), cùng một con số với thanh điều hướng.
import { useState } from 'react';
import { Link } from 'react-router';
import { useApp } from '../app/context';
import { useView } from '../app/view';
import { Button, Empty } from '../components/ui';
import { deferredItems, reviewCountLabel, waitingItems } from '../domain/review-queue';
import type { ReviewQueueItem } from '../domain/review-queue';
import { isStale, snapshot } from '../domain/selectors';
import { DraftCard, ReviewCard } from './ReviewCard';

const connectionText: Record<string, string> = { connected: 'Lâu rồi chưa có dữ liệu mới.', disconnected: 'Đã ngắt kết nối.', revoked: 'Cần kết nối lại.' };

export function ReviewPage() {
  const { store, period, location } = useApp();
  const { detail } = useView();
  const [status, setStatus] = useState<'open' | 'resolved'>('open');
  if (!store) return null;
  const queue = waitingItems(store), postponed = deferredItems(store), resolved = store.reviews.filter((r) => r.status === 'resolved').reverse();
  const assets = snapshot(store, period).holdings.filter((h) => h.issue || h.staleQuantity || h.stalePrice || h.staleFx);
  const sources = store.sources.filter((s) => s.error || s.connection !== 'connected' || isStale(store.clock, s.lastSuccess, 48));
  const empty = status === 'open' ? !queue.length && !postponed.length : !resolved.length;
  const card = (item: ReviewQueueItem) => item.kind === 'review' ? <ReviewCard key={item.id} review={item.review} /> : <DraftCard key={item.id} event={item.event} />;
  return (
    <div className="stack">
      <div className="page-heading">
        <div><h2>{queue.length ? reviewCountLabel(queue.length) : 'Không còn việc cần xem'}</h2></div>
        <div className="segmented review-filter" role="group" aria-label="Lọc theo trạng thái">
          {([['open', 'Cần xử lý'], ['resolved', 'Đã xử lý']] as const).map(([value, label]) => (
            <button key={value} type="button" className={status === value ? 'active' : ''} aria-pressed={status === value} onClick={() => setStatus(value)}>{label}</button>
          ))}
        </div>
      </div>
      <section className="grid two" aria-label={status === 'open' ? 'Việc cần xử lý' : 'Việc đã xử lý'}>
        {status === 'open'
          ? queue.map(card)
          : resolved.map((r) => <ReviewCard key={r.id} review={r} />)}
      </section>
      {status === 'open' && postponed.length > 0 && <section className="stack" aria-labelledby="review-later"><h3 id="review-later">Để sau ({postponed.length})</h3><div className="grid two">{postponed.map(card)}</div></section>}
      {empty && <Empty title={status === 'open' ? 'Bạn đã xem hết' : 'Chưa có mục nào đã xử lý'}>{status === 'open' ? 'Khi có khoản lệch, nghi trùng hoặc bản nháp chờ duyệt, chúng sẽ hiện ở đây.' : 'Mục bạn xử lý xong sẽ được lưu lại ở đây.'}</Empty>}
      {(assets.length > 0 || sources.length > 0) && (
        <section className="card">
          <h2>Tài sản và nguồn cần cập nhật</h2>
          {assets.map((h) => (
            <div className="list-row" key={h.id}>
              <div>
                <h3>{h.name}</h3>
                <p className="small muted">{[h.issue, h.staleQuantity && 'Số lượng đã hơn 30 ngày chưa cập nhật.', h.stalePrice && 'Giá đã cũ hơn 24 giờ.', h.staleFx && 'Tỷ giá đã cũ hơn 24 giờ.'].filter(Boolean).join(' ')}</p>
              </div>
              <Button onClick={() => detail({ type: 'holding', id: h.id })}>Cập nhật</Button>
            </div>
          ))}
          {sources.map((s) => (
            <div className="list-row" key={s.id}>
              <div><h3>{s.name}</h3><p className="small muted">{s.error || connectionText[s.connection]}</p></div>
              <Link className="btn" to={'/data/sources/' + s.id + location.search}>Xem nguồn</Link>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
