// FR-DASH-07: giá từ nguồn dự phòng hoặc tổng hợp phải có nhãn "Không phải giá thật".
// Giá thật = nguồn chính thức (PNJ, VNDIRECT; BTMC chỉ còn ở giá đã lưu trước đây) hoặc giá chính người dùng khai báo.
// vndirect-client: giá VNDIRECT do trình duyệt lấy, xem services/stock-prices.ts.
import type { Quote } from './model';

const OFFICIAL_SOURCE = /^(pnj-official-|btmc-official$|vndirect-(official|client)$)/;
/** Nguồn còn cập nhật thì được ưu tiên hơn giá tự nhập. BTMC đã ngừng: giá BTMC cũ không được đè giá người dùng nhập sau. Giống LIVE_SOURCE ở finweave-backend/src/engine/business.ts. */
export const LIVE_SOURCE = /^(pnj-official-|vndirect-(official|client)$)/;

export type PriceKind = 'official' | 'owner' | 'not-real';

export function priceKind(quote: Pick<Quote, 'source'>): PriceKind {
  if (OFFICIAL_SOURCE.test(quote.source)) return 'official';
  if (quote.source === 'manual-owner') return 'owner';
  return 'not-real';
}

/** FR-DASH-07: giá quá 24 giờ so với lúc xem thì phải có nhãn "cũ". */
export function isOldPrice(at: string, now = Date.now()): boolean {
  const time = Date.parse(at);
  return !Number.isFinite(time) || now - time > 86_400_000;
}

/** Tên nguồn giá để hiện cho người dùng; nguồn lạ thì giữ nguyên mã. */
export function quoteSourceLabel(source: string): string {
  if (source === 'btmc-official') return 'BTMC · giá mua vào';
  if (source.startsWith('pnj-official-')) return 'PNJ · giá mua vào';
  if (source === 'vndirect-official' || source === 'vndirect-client') return 'VNDIRECT · giá khớp';
  if (source === 'manual-owner') return 'Giá bạn khai báo';
  return source;
}
