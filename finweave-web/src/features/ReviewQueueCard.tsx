// FR-DASH-02: thẻ "Cần bạn xem" ở đầu Tổng quan khi hàng chờ có mục. Giao diện chỉ đủ dùng; tô ở M10.
import { useMemo } from 'react';
import { Link } from 'react-router';
import { useApp } from '../app/context';
import { reviewQueue } from '../domain/review-queue';

export function ReviewQueueCard() {
  const { store, location } = useApp();
  const items = useMemo(() => (store ? reviewQueue(store) : []), [store]);
  if (!items.length) return null;
  const drafts = items.filter(i => i.kind === 'draft').length;
  const duplicates = items.filter(i => i.kind === 'review' && i.source === 'duplicate').length;
  return (
    <section className="card row between review-queue-card" data-testid="review-queue-card" data-count={items.length} aria-labelledby="review-queue-title">
      <div className="stack" style={{ gap: 4 }}>
        <h2 id="review-queue-title" className="hero-label">Cần bạn xem: {items.length} mục</h2>
        <p className="small muted">
          {drafts > 0 && `${drafts} giao dịch chờ duyệt`}{drafts > 0 && duplicates > 0 && ' · '}{duplicates > 0 && `${duplicates} khoản nghi trùng`}
        </p>
      </div>
      <Link className="btn primary" to={'/data/review' + location.search} data-testid="review-queue-open">Mở hàng chờ</Link>
    </section>
  );
}
