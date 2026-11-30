// FR-DASH-07: giá từ nguồn dự phòng hoặc tổng hợp phải có nhãn "Không phải giá thật".
// Giá thật = nguồn chính thức (BTMC, PNJ, VNDIRECT) hoặc giá chính người dùng khai báo.
import type { Quote } from './model';

const OFFICIAL_SOURCE = /^(pnj-official-|btmc-official$|vndirect-official$)/;

export type PriceKind = 'official' | 'owner' | 'not-real';

export function priceKind(quote: Pick<Quote, 'source'>): PriceKind {
  if (OFFICIAL_SOURCE.test(quote.source)) return 'official';
  if (quote.source === 'manual-owner') return 'owner';
  return 'not-real';
}
