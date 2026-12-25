/**
 * J04 (UAT 25/12/2026): máy chủ Render không lấy được BTMC và VNDIRECT, còn cổng Cloudflare thì có thể.
 * Cổng chỉ chuyển nguyên dữ liệu gốc của đúng hai địa chỉ công khai dưới đây; không đọc, không tự tạo giá.
 * Địa chỉ phải giống MARKET_SOURCES ở finweave-backend/src/runtime/market-data.ts (có test).
 */
export const MARKET_SOURCE_URLS = {
  btmc: 'https://btmc.vn/Home/BGiaVang',
  vndirect: 'https://api-finfo.vndirect.com.vn/v4/stock_prices?sort=date:desc,time:desc&size=200&q=code%3AACB%2CBID%2CCMG%2CCTG%2CCTR%2CDGC%2CFPT%2CFRT%2CGAS%2CGMD%2CHCM%2CHDB%2CHPG%2CHSG%2CHVN%2CKDH%2CMBB%2CMSN%2CMWG%2CNLG%2CPLX%2CPNJ%2CPOW%2CPVD%2CPVS%2CREE%2CSAB%2CSHB%2CSSI%2CSTB%2CTCB%2CTPB%2CVCB%2CVCI%2CVHM%2CVIB%2CVIC%2CVJC%2CVND%2CVNM%2CVPB%2CVRE',
} as const;
export type RelayedSource = keyof typeof MARKET_SOURCE_URLS;

const SOURCE_TIMEOUT_MS = 3_000;
const MAX_SOURCE_CHARS = 220_000;

async function readSource(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(SOURCE_TIMEOUT_MS) });
    if (!res.ok) return null;
    const text = await res.text();
    return text && text.length <= MAX_SOURCE_CHARS ? text : null;
  } catch {
    return null;
  }
}

/** Dữ liệu gốc của các nguồn máy chủ báo thiếu; null khi không lấy được nguồn nào. */
export async function readMissingSources(missing: unknown): Promise<Partial<Record<RelayedSource, string>> | null> {
  if (!Array.isArray(missing)) return null;
  const wanted = (Object.keys(MARKET_SOURCE_URLS) as RelayedSource[]).filter(source => missing.includes(source));
  const texts = await Promise.all(wanted.map(source => readSource(MARKET_SOURCE_URLS[source])));
  const found: Partial<Record<RelayedSource, string>> = {};
  wanted.forEach((source, i) => { const text = texts[i]; if (text) found[source] = text; });
  return Object.keys(found).length ? found : null;
}
