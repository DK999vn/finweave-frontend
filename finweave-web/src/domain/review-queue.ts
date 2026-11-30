// FR-DASH-02: hàng "Cần bạn xem" = mục kiểm tra đang mở (nghi trùng, chênh lệch, phân loại…) + giao dịch nháp chờ duyệt
// (từ ảnh, file, chat, giọng nói rảnh tay) chưa có mục kiểm tra riêng. Tổng quan, badge và trang Kiểm tra dữ liệu dùng chung.
import type { Store } from './model';

export interface ReviewQueueItem {
  id: string;
  kind: 'review' | 'draft';
  /** Loại mục kiểm tra (duplicate, cash…) hoặc nguồn của bản nháp (screenshot, import, chat…). */
  source: string;
  label: string;
}

export function reviewQueue(store: Store): ReviewQueueItem[] {
  const open = store.reviews.filter(r => r.status === 'open');
  const covered = new Set(open.map(r => r.event).filter((id): id is string => Boolean(id)));
  const drafts = store.events.filter(e => e.posting === 'draft' && !covered.has(e.id));
  return [
    ...open.map(r => ({ id: r.id, kind: 'review' as const, source: r.type, label: r.title })),
    ...drafts.map(e => ({ id: e.id, kind: 'draft' as const, source: e.source, label: e.description })),
  ];
}
