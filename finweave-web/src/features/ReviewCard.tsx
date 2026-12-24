// Thẻ một việc cần xem, dùng chung cho trang Kiểm tra dữ liệu và hộp thoại chi tiết (FR-TXN-07).
import { useState } from 'react';
import { useApp } from '../app/context';
import { useView } from '../app/view';
import { REVIEW_DONE, reviewCommandData, reviewSpec } from '../app/review-actions';
import { Badge, Button } from '../components/ui';
import type { Event, Review } from '../domain/model';
import { describeReview, isDeferred, plainDescription } from '../domain/review-view';
import type { ReviewActionKey } from '../domain/review-view';
import { money } from '../domain/selectors';
import './review.css';

/** onLeave: đóng hộp thoại đang mở trước khi mở bước xem trước, hoặc sau khi để sau. */
export function ReviewActions({ review, onLeave }: { review: Review; onLeave?: () => void }) {
  const { store, masked, performLatest, setToast } = useApp();
  const { setAction } = useView();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!store || review.status !== 'open') return null;
  const run = async (key: ReviewActionKey) => {
    if (key !== 'ignore') {
      onLeave?.();
      setAction({ ...reviewSpec(store, review, key, masked), onDone: () => setToast(REVIEW_DONE[key]) });
      return;
    }
    setBusy(true); setError('');
    try {
      await performLatest('resolve', reviewCommandData(review, key));
      setToast(REVIEW_DONE[key]);
      onLeave?.();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return <>
    {error && <p className="notice error" role="alert">{error}</p>}
    <div className="review-actions">
      {describeReview(store, review, masked).actions.filter((a) => a.key !== 'ignore' || !isDeferred(review)).map((a, i) => (
        <Button key={a.key} variant={a.key === 'ignore' ? 'ghost' : i === 0 ? 'primary' : ''} disabled={busy} onClick={() => void run(a.key)}>{a.label}</Button>
      ))}
    </div>
  </>;
}

export function ReviewCard({ review }: { review: Review }) {
  const { store, masked } = useApp();
  const { detail } = useView();
  if (!store) return null;
  const view = describeReview(store, review, masked), open = review.status === 'open';
  return (
    <article className="card review-card" data-type={review.type}>
      <div className="row between"><Badge tone={!open || isDeferred(review) ? 'unknown' : 'warning'}>{!open ? 'Đã xử lý' : isDeferred(review) ? 'Để sau' : 'Cần xử lý'}</Badge><button type="button" className="table-btn" onClick={() => detail({ type: 'review', id: review.id })}>Xem chi tiết</button></div>
      <h3>{view.title}</h3>
      <p className="small muted">{view.explain}</p>
      <ReviewActions review={review} />
    </article>
  );
}

export function DraftCard({ event }: { event: Event }) {
  const { masked, setToast } = useApp();
  const { openAction, setAction, detail } = useView();
  const post = () => setAction({ kind: 'postDraft', title: 'Ghi vào sổ', description: 'Khoản này sẽ được tính vào số dư.', data: { id: event.id, reason: 'Đúng là khoản của mình' }, fields: [], skipForm: true, onDone: () => setToast('Đã ghi vào sổ.') });
  return (
    <article className="card review-card" data-type="draft">
      <div className="row between"><Badge tone="unknown">Bản nháp</Badge><button type="button" className="table-btn" onClick={() => detail({ type: 'event', id: event.id })}>Xem chi tiết</button></div>
      <h3>{masked ? 'Một bản nháp chưa ghi vào sổ' : `“${plainDescription(event)}” ${money(event.amount)} chưa ghi vào sổ`}</h3>
      <p className="small muted">Bản nháp chưa tính vào số dư. Kiểm tra rồi ghi vào sổ, sửa hoặc xóa.</p>
      <div className="review-actions">
        <Button variant="primary" onClick={post}>Ghi vào sổ</Button>
        <Button onClick={() => openAction('correct', event.id)}>Sửa</Button>
        <Button variant="ghost" onClick={() => openAction('deleteEvent', event.id)}>Xóa</Button>
      </div>
    </article>
  );
}
