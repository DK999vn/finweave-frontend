// Nguồn sản phẩm thật dự phòng khi Google Search không dùng được (hết hạn mức 429): API tìm kiếm công khai của Tiki.
// Chỉ gửi từ khóa sản phẩm đã làm sạch và khoảng giá; không gửi sổ cái, tên, số điện thoại hay email.
// Ưu/nhược điểm lấy từ số liệu Tiki trả về (đánh giá, lượt bán, giảm giá), không để model tự viết.
import { cleanProductTitle, type GroundedProductSeed } from './shopping-decision.ts';
import { extractShoppingBudget, scoreHeadphoneIntentFit } from './shopping-helpers.ts';

const TIKI_SEARCH_URL = 'https://tiki.vn/api/v2/products';
const MAX_RESULTS = 8;
const CACHE_TTL_MS = 10 * 60_000;
const CACHE_MAX = 100;
const cache = new Map<string, { at: number; result: RetailSearchResult }>();

export interface RetailSearchResult {
  keyword: string;
  products: GroundedProductSeed[];
}

const fold = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();

// So khớp có dấu (sau khi viết thường) để "từ" không nuốt mất "tủ", "giá" không nuốt "gia dụng".
// Bản không dấu chỉ giữ những từ không trùng tên hàng (không có "ban" = bàn, "co" = cọ, "nen" = nến, "gia" = gia dụng).
const LEAD_SKIP = new Set(
  'tìm tim giúp giup giùm dùm hộ mình minh tôi toi em anh chị bạn cho xin hỏi gợi ý tư vấn so sánh có nên muốn muon cần mua định sắp đang hãy thử xem ơi ạ chọn một cái chiếc giá nào về để dành de danh tiết kiệm tiet kiem tích lũy tich luy'.split(' '),
);
const STOP_AFTER = new Set(
  'khoảng khoang tầm dưới duoi trên tren từ tối đến tới giá ngân đáng tốt rẻ nào không khong có được để vì nhưng xem bây hay hoặc thì mà liệu nhé ạ đi ở tại loại mẫu tháng ví trả góp nên mua so hôm ngày'.split(' '),
);
const MONEY_UNIT = /^(?:tỷ|tỉ|ty|ti|triệu|trieu|tr|củ|cu|k|nghìn|nghin|ngàn|ngan|đồng|dong|vnd|đ|d)$/i;
const MONEY_WITH_UNIT = /^\d+(?:[.,]\d+)*(?:k|tr|m|đ|d|vnd|củ|triệu|trieu)$/i;

/**
 * "Tìm giúp mình tai nghe chống ồn khoảng 4 triệu đáng mua nhất?" -> "tai nghe chống ồn".
 * Bỏ phần đầu (tìm giúp mình, có nên mua), lấy cụm tên hàng, dừng ở số tiền hoặc từ nối.
 */
export function extractShoppingKeyword(query: string): string | null {
  const raw = query.normalize('NFC').split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const endsClause = /[,.;!?]$/.test(raw[i]);
    const tok = raw[i].replace(/^[("'“”]+|[)"'“”,.;:!?]+$/g, '');
    if (!tok) continue;
    const low = tok.toLowerCase();
    const next = (raw[i + 1] ?? '').replace(/[,.;:!?]+$/, '');
    const isMoney =
      MONEY_WITH_UNIT.test(low) || MONEY_UNIT.test(low) || (/^\d+(?:[.,]\d+)*$/.test(low) && MONEY_UNIT.test(next));
    // "không"/"có" là một phần tên hàng ("không dây", "không khí", "có dây") trừ khi đứng cuối câu hỏi.
    const partOfName =
      /^(?:không|khong|có)$/.test(low) && !endsClause && !!next && !STOP_AFTER.has(next.toLowerCase()) && !MONEY_UNIT.test(next);
    if (!out.length) {
      if (isMoney || LEAD_SKIP.has(low)) continue;
    } else if (isMoney || (STOP_AFTER.has(low) && !partOfName)) {
      break;
    }
    // Không gửi thứ trông như email hay số điện thoại/tài khoản; bỏ cả phần đứng trước, tìm lại tên hàng phía sau.
    if (tok.includes('@') || /\d{7,}/.test(tok.replace(/[.,\s-]/g, ''))) {
      out.length = 0;
      continue;
    }
    out.push(tok);
    if (out.length >= 8 || (endsClause && out.length)) break;
  }
  const keyword = out.join(' ').trim();
  return keyword.length >= 2 ? keyword : null;
}

interface TikiItem {
  id?: number;
  name?: string;
  price?: number;
  original_price?: number;
  discount_rate?: number;
  rating_average?: number;
  review_count?: number;
  url_path?: string;
  thumbnail_url?: string;
  quantity_sold?: { value?: number; text?: string };
  seller_name?: string;
  brand_name?: string;
  inventory_status?: string;
}

function safeTikiImageUrl(raw: unknown): string | undefined {
  const str = String(raw ?? '').trim();
  if (!str) return undefined;
  try {
    const u = new URL(str);
    if (u.protocol !== 'https:') return undefined;
    if (u.hostname === 'salt.tikicdn.com' || u.hostname === 'vcdn.tikicdn.com') {
      return u.toString().slice(0, 400);
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function toSeed(p: TikiItem, budgetCapVnd: number | null): GroundedProductSeed | null {
  const title = cleanProductTitle(String(p.name ?? '').trim(), 84);
  const price = Math.round(Number(p.price));
  const rawPath = String(p.url_path ?? '');
  // Chỉ nhận đường dẫn tương đối của Tiki; "//host", "scheme:" hay "\" đều bị loại.
  if (!rawPath || rawPath.startsWith('//') || rawPath.includes('\\') || /^[a-z][a-z0-9+.-]*:/i.test(rawPath)) return null;
  const path = rawPath.replace(/^\/+/, '');
  if (!title || !Number.isFinite(price) || price < 1000 || !path) return null;
  if (p.inventory_status && p.inventory_status !== 'available') return null;
  let url: URL;
  try {
    url = new URL(`https://tiki.vn/${path}`);
  } catch {
    return null;
  }
  if (url.hostname !== 'tiki.vn') return null;
  const rating = Number(p.rating_average) || 0;
  const reviews = Number(p.review_count) || 0;
  const sold = Number(p.quantity_sold?.value) || 0;
  const discount = Number(p.discount_rate) || 0;
  const origPrice = Math.round(Number(p.original_price) || 0);
  const imageUrl = safeTikiImageUrl(p.thumbnail_url);
  const brandName = p.brand_name && !/^(?:oem|no brand)$/i.test(p.brand_name) ? String(p.brand_name).slice(0, 60) : undefined;
  const pros: string[] = [];
  if (rating >= 4 && reviews >= 5) pros.push(`Đánh giá ${rating.toFixed(1)}★ từ ${reviews} lượt mua trên Tiki`);
  if (sold >= 50) pros.push(p.quantity_sold?.text ? `${p.quantity_sold.text} trên Tiki` : `Đã bán ${sold} trên Tiki`);
  if (discount >= 5) pros.push(`Đang giảm ${discount}% so với giá niêm yết`);
  if (brandName) pros.push(`Thương hiệu ${brandName}`);
  const cons: string[] = [];
  if (budgetCapVnd && price > budgetCapVnd) cons.push(`Vượt ngân sách bạn nêu khoảng ${Math.round(((price - budgetCapVnd) / budgetCapVnd) * 100)}%`);
  if (reviews === 0) cons.push('Chưa có đánh giá của người mua trên Tiki');
  else if (reviews < 5) cons.push('Còn ít đánh giá, nên đọc kỹ mô tả và chính sách đổi trả');
  cons.push('Giá Tiki có thể đổi theo giờ, kiểm tra lại trước khi đặt');
  return {
    title,
    priceVnd: price,
    merchantName: `Tiki${p.seller_name ? ` · ${String(p.seller_name).slice(0, 60)}` : ''}`,
    sourceUrl: url.toString(),
    ...(imageUrl ? { imageUrl } : {}),
    ...(origPrice > price ? { originalPriceVnd: origPrice } : {}),
    ...(discount > 0 ? { discountRatePct: Math.round(discount) } : {}),
    ...(rating > 0 ? { ratingAverage: Math.round(rating * 10) / 10 } : {}),
    ...(reviews >= 0 ? { reviewCount: Math.round(reviews) } : {}),
    ...(sold >= 0 ? { soldCount: Math.round(sold) } : {}),
    ...(brandName ? { brandName } : {}),
    pros,
    cons,
  };
}

/** Xếp hạng: khớp từ khóa trước, rồi độ tin cậy (đánh giá, lượt bán), rồi thứ tự liên quan của Tiki. */
// Phụ kiện đi kèm (ốp, miếng dán, cáp sạc...) chỉ giữ khi người dùng hỏi đúng món đó.
const ACCESSORY_PHRASES = [
  'op lung', 'mieng dan', 'cuong luc', 'bao da', 'day deo', 'gia do', 'phu kien', 'dan man hinh', 'day cap',
  'cu sac', 'cap sac', 'sac du phong', 'tui dung', 'tui chong', 'dem tai', 'nut tai', 'hop dung', 'danh cho', 'tuong thich',
];

function rankItems(
  items: TikiItem[],
  keyword: string,
  budgetCapVnd: number | null,
  budgetMode: 'around' | 'max' = 'max',
  rawQuery = keyword,
): GroundedProductSeed[] {
  const kwFolded = ` ${fold(keyword).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const words = kwFolded.trim().split(/\s+/).filter((w) => w.length >= 2 || /\d/.test(w));
  // Số đời máy phải khớp đúng: "iPhone 16" không lấy 17; mã "WH-1000XM5" không lấy "WF-1000XM5".
  const rawCodes = keyword.split(/\s+/).map((t) => fold(t).replace(/[^a-z0-9]/g, '')).filter((t) => /\d/.test(t));
  const numberCodes = rawCodes.filter((t) => /^\d+$/.test(t));
  const mixedCodes = rawCodes.filter((t) => !/^\d+$/.test(t));
  const scored = items
    .map((p, idx) => {
      const rawTitle = String(p.name ?? '');
      const name = ` ${fold(rawTitle).replace(/[^a-z0-9]+/g, ' ')} `;
      const compactName = name.replace(/\s+/g, '');
      const isAccessory =
        (name.startsWith(' op ') || ACCESSORY_PHRASES.some((ph) => name.includes(` ${ph} `))) &&
        !kwFolded.startsWith(' op ') && !ACCESSORY_PHRASES.some((ph) => kwFolded.includes(` ${ph} `));
      const asksHeadphone = /\b(?:tai nghe|headphone|earphone|earbud)\b/.test(kwFolded);
      const asksStudioGear = /\b(?:kiem am|studio|phong thu|bo chia|chia cong|mixer|soundcard|dac|amp)\b/.test(fold(rawQuery));
      const isProStudioSplitter =
        asksHeadphone &&
        !asksStudioGear &&
        (/\b(?:bo chia|chia cong|4 cong|8 cong|6 cong|kiem am|phong thu|studio|mixer|soundcard|sound card|ha400|ma400|mh400)\b/.test(name) ||
          compactName.includes('headphoneamp'));
      // Sách có chữ trùng từ khóa ("Người yêu tôi tựa như hoa anh đào" khi tìm hoa) chỉ lấy khi người dùng hỏi sách.
      const isBook = /^ (?:sach|truyen|tieu thuyet|combo sach) /.test(name) && !/\b(?:sach|truyen|tieu thuyet|ebook)\b/.test(fold(rawQuery));
      const exactModel = numberCodes.every((w) => name.includes(` ${w} `)) && mixedCodes.every((c) => compactName.includes(c));
      const match =
        isAccessory || isProStudioSplitter || isBook || !exactModel || !words.length ? 0 : words.filter((w) => name.includes(` ${w} `)).length / words.length;
      const reviews = Number(p.review_count) || 0;
      const reviewPenalty = reviews === 0 ? -0.9 : reviews < 5 ? -0.35 : 0;
      const trust = Math.min(
        2.5,
        (Number(p.rating_average) || 0) * Math.log10(1 + reviews) * 0.25 +
          Math.log10(1 + (Number(p.quantity_sold?.value) || 0)) * 0.2,
      );
      const intentFit = scoreHeadphoneIntentFit(rawTitle, rawQuery);
      const priceVnd = Number(p.price) || 0;
      let budgetFit = 0;
      if (budgetCapVnd && budgetCapVnd > 0 && priceVnd > 0) {
        const ratio = priceVnd / budgetCapVnd;
        if (budgetMode === 'around') {
          budgetFit = ratio >= 0.7 && ratio <= 1.12 ? 2.2 - Math.abs(1 - ratio) : ratio < 0.6 ? -2.5 : 0.4;
        } else if (ratio >= 0.5 && ratio <= 1.0) {
          budgetFit = 0.6;
        }
      }
      return {
        p,
        match,
        score: match * 2 + intentFit + budgetFit + trust + reviewPenalty + (1 - idx / Math.max(1, items.length)) * 0.6,
      };
    })
    .filter((x) => x.match >= (words.length <= 1 ? 1 : 0.6));
  let pool = scored;
  if (!budgetCapVnd) {
    // Không nêu ngân sách: bỏ phụ kiện rẻ bất thường so với mặt bằng (VD miếng dán khi hỏi điện thoại).
    const prices = scored.map((x) => Number(x.p.price) || 0).sort((a, b) => a - b);
    const median = prices[Math.floor(prices.length / 2)] ?? 0;
    pool = scored.filter((x) => (Number(x.p.price) || 0) >= median * 0.2);
  }
  const seen = new Set<string>();
  const out: GroundedProductSeed[] = [];
  for (const { p } of pool.sort((a, b) => b.score - a.score)) {
    const key = fold(String(p.name ?? '')).replace(/[^a-z0-9]+/g, '').slice(0, 40);
    if (seen.has(key)) continue;
    const seed = toSeed(p, budgetCapVnd);
    if (!seed) continue;
    seen.add(key);
    out.push(seed);
    if (out.length >= MAX_RESULTS) break;
  }
  return out;
}

async function fetchTiki(fetcher: typeof fetch, keyword: string, range: [number, number] | null, timeoutMs: number): Promise<TikiItem[]> {
  const url = new URL(TIKI_SEARCH_URL);
  url.searchParams.set('limit', '40');
  url.searchParams.set('q', keyword);
  if (range) url.searchParams.set('price', `${range[0]},${range[1]}`);
  const res = await fetcher(url.toString(), { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) return [];
  const json: any = await res.json().catch(() => null);
  return Array.isArray(json?.data) ? json.data : [];
}

/** Trả về ít nhất 2 sản phẩm thật từ Tiki, hoặc null (không có từ khóa, Tiki lỗi, quá ít kết quả). */
export async function searchTikiProducts(
  query: string,
  budgetCapVnd: number | null,
  opts: { fetcher: typeof fetch; timeoutMs?: number },
): Promise<RetailSearchResult | null> {
  const keyword = extractShoppingKeyword(query);
  if (!keyword) return null;
  const parsedBudget = extractShoppingBudget(query);
  const budgetMode = parsedBudget?.mode ?? 'max';
  const cacheKey = `${fold(keyword)}|${budgetCapVnd ?? ''}|${budgetMode}`;
  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.result;
  const timeoutMs = opts.timeoutMs ?? 6000;
  try {
    const primaryRange: [number, number] | null = budgetCapVnd
      ? budgetMode === 'around'
        ? [Math.round(budgetCapVnd * 0.65), Math.round(budgetCapVnd * 1.15)]
        : [Math.round(budgetCapVnd * 0.3), Math.round(budgetCapVnd * 1.05)]
      : null;
    let products = rankItems(await fetchTiki(opts.fetcher, keyword, primaryRange, timeoutMs), keyword, budgetCapVnd, budgetMode, query);
    if (products.length < 2 && primaryRange && budgetMode === 'around') {
      const widerRange: [number, number] = [Math.round(budgetCapVnd! * 0.4), Math.round(budgetCapVnd! * 1.2)];
      products = rankItems(await fetchTiki(opts.fetcher, keyword, widerRange, timeoutMs), keyword, budgetCapVnd, budgetMode, query);
    }
    if (products.length < 2 && primaryRange) {
      products = rankItems(await fetchTiki(opts.fetcher, keyword, null, timeoutMs), keyword, budgetCapVnd, budgetMode, query);
    }
    if (products.length < 2) return null;
    const result = { keyword, products };
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
    cache.set(cacheKey, { at: Date.now(), result });
    return result;
  } catch {
    return null;
  }
}
