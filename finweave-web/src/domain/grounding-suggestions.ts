export interface GroundingSearchSuggestions {
  renderedContent?: string;
  queries: string[];
  retrievedAt: string;
}

export interface SearchSuggestionLink {
  label: string;
  url: string;
}

const ALLOWED_GOOGLE_ORIGINS = new Set([
  'https://vertexaisearch.cloud.google.com',
  'https://www.google.com',
  'https://google.com',
]);

const STRIPPED_TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'ref',
  'aff_id',
  'affiliate',
  'fbclid',
  'gclid',
]);

function sanitizeGoogleSuggestionUrl(rawUrl: string): string | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (!ALLOWED_GOOGLE_ORIGINS.has(parsed.origin)) return null;
  if (parsed.origin !== 'https://vertexaisearch.cloud.google.com' && parsed.pathname !== '/search') {
    return null;
  }
  for (const key of [...parsed.searchParams.keys()]) {
    if (STRIPPED_TRACKING_PARAMS.has(key.toLowerCase())) {
      parsed.searchParams.delete(key);
    }
  }
  return parsed.toString();
}

function decodeBasicEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function stripHtmlTags(raw: string): string {
  return decodeBasicEntities(raw.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts Google Search Suggestion chips from Gemini grounding metadata without
 * injecting raw HTML into the DOM and without adding any click-tracking parameters (CON-V04).
 */
export function parseSearchSuggestionLinks(suggestions?: GroundingSearchSuggestions | null): SearchSuggestionLink[] {
  if (!suggestions) return [];

  const links: SearchSuggestionLink[] = [];
  const seenUrls = new Set<string>();
  const seenLabels = new Set<string>();

  if (typeof suggestions.renderedContent === 'string' && suggestions.renderedContent.trim()) {
    const anchorRe = /<a\b[^>]*\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi;
    let match: RegExpExecArray | null;
    while ((match = anchorRe.exec(suggestions.renderedContent)) !== null) {
      const rawHref = decodeBasicEntities(match[1] ?? match[2] ?? '');
      const cleanUrl = sanitizeGoogleSuggestionUrl(rawHref);
      const label = stripHtmlTags(match[3] ?? '').slice(0, 120);
      if (!cleanUrl || !label) continue;
      if (seenUrls.has(cleanUrl) || seenLabels.has(label.toLowerCase())) continue;
      seenUrls.add(cleanUrl);
      seenLabels.add(label.toLowerCase());
      links.push({ label, url: cleanUrl });
      if (links.length >= 8) break;
    }
  }

  if (links.length > 0) return links;

  const queries = Array.isArray(suggestions.queries) ? suggestions.queries : [];
  for (const q of queries) {
    const label = String(q ?? '').trim().slice(0, 120);
    if (!label || seenLabels.has(label.toLowerCase())) continue;
    const url = `https://www.google.com/search?q=${encodeURIComponent(label)}`;
    if (seenUrls.has(url)) continue;
    seenUrls.add(url);
    seenLabels.add(label.toLowerCase());
    links.push({ label, url });
    if (links.length >= 8) break;
  }

  return links;
}
