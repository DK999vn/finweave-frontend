// Tìm sản phẩm cho tư vấn mua sắm: Google Search grounding, dự phòng bằng Tiki, cuối cùng là danh mục có sẵn.
import { aiProviderKey } from './openrouter-bridge.ts';
import { postGeminiChat } from './gemini-chain.ts';
import { extractGroundingSearchSuggestions, type GroundingSearchSuggestions } from './grounding-suggestions.ts';
import {
  buildCuratedShoppingCatalog,
  groundedProductsToOptions,
  MAX_SHOPPING_PRODUCTS,
  type GroundedProductSeed,
  type PaymentPerkRule,
  type ShoppingProductOption,
} from './shopping-decision.ts';
import { searchTikiProducts } from './shopping-retail-search.ts';

/**
 * Real product search via Gemini + Google Search grounding. Returns null when no key, on timeout,
 * or when the answer cannot be parsed into at least two priced products.
 */
export async function searchShoppingProductsGroundedWithSuggestions(
  query: string,
  budgetCapVnd: number | null,
  opts: { fetcher?: typeof fetch; timeoutMs?: number } = {},
): Promise<{ products: GroundedProductSeed[]; searchSuggestions?: GroundingSearchSuggestions } | null> {
  const key = aiProviderKey();
  if (!key) return null;
  const budgetLine = budgetCapVnd ? `Ngân sách tối đa khoảng ${budgetCapVnd} VND.` : '';
  const prompt =
    `Dùng Google Search tìm tối đa ${MAX_SHOPPING_PRODUCTS} sản phẩm khác nhau (ít nhất 2) đang được bán tại Việt Nam phù hợp yêu cầu: "${query.slice(0, 300)}". ${budgetLine}\n` +
    'Chỉ trả về DUY NHẤT một mảng JSON, không markdown, dạng ' +
    '[{"title":"...","priceVnd":12345000,"merchantName":"...","url":"https://...","pros":["...","..."],"cons":["..."]}]. ' +
    'priceVnd là giá niêm yết hiện tại (số nguyên VND), url là trang sản phẩm thật bạn vừa tìm thấy. Không bịa sản phẩm.';
  try {
    const attemptTimeoutMs = opts.timeoutMs ?? 9000;
    const hit = await postGeminiChat({
      key,
      kind: 'search',
      fetcher: opts.fetcher,
      attemptTimeoutMs,
      deadline: Date.now() + attemptTimeoutMs + 4000,
      body: () => ({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 2400 }, // FR-SHOP-03: đủ cho 10 sản phẩm
      }),
    });
    if (!hit) return null;
    const { res } = hit;
    const json: any = await res.json();
    const candidate = json?.candidates?.[0];
    const text = (candidate?.content?.parts ?? []).map((p: any) => p?.text ?? '').join('\n');
    const start = text.indexOf('[');
    const end = text.lastIndexOf(']');
    if (start < 0 || end <= start) return null;
    const parsed = JSON.parse(text.slice(start, end + 1));
    if (!Array.isArray(parsed)) return null;
    const groundingUrls: string[] = (candidate?.groundingMetadata?.groundingChunks ?? [])
      .map((c: any) => String(c?.web?.uri ?? ''))
      .filter((u: string) => /^https:\/\//.test(u));
    const items: GroundedProductSeed[] = parsed
      .map((p: any, i: number) => ({
        title: String(p?.title ?? '').trim(),
        priceVnd: Math.round(Number(String(p?.priceVnd ?? '').toString().replace(/[^0-9]/g, ''))),
        merchantName: String(p?.merchantName ?? '').trim(),
        sourceUrl: /^https:\/\//.test(String(p?.url ?? '')) ? String(p.url) : groundingUrls[i] ?? '',
        pros: Array.isArray(p?.pros) ? p.pros.map(String) : [],
        cons: Array.isArray(p?.cons) ? p.cons.map(String) : [],
      }))
      .filter((p: GroundedProductSeed) => p.title && p.priceVnd >= 1000 && p.sourceUrl);
    if (items.length < 2) return null;
    const searchSuggestions = extractGroundingSearchSuggestions(candidate, new Date().toISOString(), query);
    return { products: items.slice(0, MAX_SHOPPING_PRODUCTS), ...(searchSuggestions ? { searchSuggestions } : {}) };
  } catch {
    return null;
  }
}

export async function searchShoppingProductsGrounded(
  query: string,
  budgetCapVnd: number | null,
  opts: { fetcher?: typeof fetch; timeoutMs?: number } = {},
): Promise<GroundedProductSeed[] | null> {
  const res = await searchShoppingProductsGroundedWithSuggestions(query, budgetCapVnd, opts);
  return res?.products ?? null;
}

/** Grounded products when Gemini is available, otherwise the curated catalogue / honest price-range fallback. */
export type ShoppingSource = 'google_search' | 'tiki' | 'curated';

/**
 * Thứ tự nguồn: Google Search grounding -> Tiki (giá thật, khi được truyền retailFetcher) -> danh mục có sẵn.
 * Test không truyền retailFetcher nên không gọi mạng thật.
 */
export async function resolveShoppingOptions(
  query: string,
  budgetCapVnd: number | null,
  perks: readonly PaymentPerkRule[],
  allowGemini = true,
  opts: { fetcher?: typeof fetch; timeoutMs?: number; retailFetcher?: typeof fetch } = {},
): Promise<{
  products: ShoppingProductOption[];
  grounded: boolean;
  source: ShoppingSource;
  searchSuggestions?: GroundingSearchSuggestions;
}> {
  if (allowGemini) {
    const grounded = await searchShoppingProductsGroundedWithSuggestions(query, budgetCapVnd, opts);
    if (grounded) {
      const products = groundedProductsToOptions(query, grounded.products, perks);
      if (products.length >= 2) {
        return {
          products,
          grounded: true,
          source: 'google_search',
          ...(grounded.searchSuggestions ? { searchSuggestions: grounded.searchSuggestions } : {}),
        };
      }
    }
  }
  if (opts.retailFetcher) {
    const retail = await searchTikiProducts(query, budgetCapVnd, { fetcher: opts.retailFetcher });
    if (retail) {
      const products = groundedProductsToOptions(query, retail.products, perks);
      if (products.length >= 2) return { products, grounded: false, source: 'tiki' };
    }
  }
  return { products: buildCuratedShoppingCatalog(query, budgetCapVnd, perks), grounded: false, source: 'curated' };
}
