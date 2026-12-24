// FR-DASH-02: hàng "việc cần bạn xem" = mục đối soát đang mở (nghi trùng, chênh lệch, phân loại…) + giao dịch nháp chờ duyệt
// (từ ảnh, file, chat, giọng nói rảnh tay) chưa có mục riêng. Số đếm trên thanh điều hướng và trang Kiểm tra dữ liệu dùng chung.
import type { Event, Review, Store } from './model';
import { isDeferred } from './review-view';

export type ReviewQueueItem =
  | { id: string; kind: 'review'; source: string; review: Review }
  | { id: string; kind: 'draft'; source: string; event: Event };

/** Nháp do chính người dùng bỏ ("Không ghi", "Đúng là trùng") thì đã duyệt xong, không hỏi lại. */
function draftsToReview(store: Store) {
  const handled = new Set(store.reviews.map((r) => r.event).filter((id): id is string => Boolean(id)));
  return store.events.filter((e) => e.posting === 'draft' && e.reconciliation !== 'linked' && !handled.has(e.id));
}

/** Mọi việc còn mở, kể cả mục đã "Để sau". */
export function reviewQueue(store: Store): ReviewQueueItem[] {
  const open = store.reviews.filter((r) => r.status === 'open').map((review) => ({ id: review.id, kind: 'review' as const, source: review.type, review }));
  const drafts = draftsToReview(store).map((event) => ({ id: event.id, kind: 'draft' as const, source: event.source, event }));
  return [...open, ...drafts];
}

const deferred = (item: ReviewQueueItem) => item.kind === 'review' && isDeferred(item.review);
/** Việc đang chờ: con số duy nhất hiện trên thanh điều hướng và đầu trang Kiểm tra dữ liệu. "Để sau" thì không nhắc nữa. */
export const waitingItems = (store: Store) => reviewQueue(store).filter((item) => !deferred(item));
export const deferredItems = (store: Store) => reviewQueue(store).filter(deferred);

export const reviewCountLabel = (count: number) => `${count} việc cần bạn xem`;
