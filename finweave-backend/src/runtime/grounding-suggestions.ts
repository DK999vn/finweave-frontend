// Gợi ý tìm kiếm (Search Suggestions) mà Google Search grounding trả kèm câu trả lời; phải hiển thị theo điều khoản của Google.
export interface GroundingSearchSuggestions {
  renderedContent?: string;
  queries: string[];
  retrievedAt: string;
}

export function extractGroundingSearchSuggestions(
  candidate: any,
  retrievedAt: string,
  fallbackQuery?: string,
): GroundingSearchSuggestions | undefined {
  const gm = candidate?.groundingMetadata;
  if (!gm || typeof gm !== 'object') return undefined;

  const renderedRaw = typeof gm?.searchEntryPoint?.renderedContent === 'string' ? gm.searchEntryPoint.renderedContent.trim() : '';
  const rawQueries: unknown[] = Array.isArray(gm?.webSearchQueries) ? gm.webSearchQueries : [];
  const seen = new Set<string>();
  const queries: string[] = [];
  for (const q of rawQueries) {
    const clean = typeof q === 'string' ? q.trim().slice(0, 160) : '';
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      queries.push(clean);
      if (queries.length >= 8) break;
    }
  }

  const hasWebChunks = Array.isArray(gm?.groundingChunks)
    && gm.groundingChunks.some((c: any) => /^https?:\/\//i.test(String(c?.web?.uri ?? '')));

  if (!renderedRaw && !queries.length) {
    if (!hasWebChunks) return undefined;
    const fb = typeof fallbackQuery === 'string' ? fallbackQuery.trim().slice(0, 160) : '';
    if (fb) queries.push(fb);
    else return undefined;
  }

  return {
    ...(renderedRaw ? { renderedContent: renderedRaw } : {}),
    queries,
    retrievedAt,
  };
}

export function mergeSearchSuggestions(
  current?: GroundingSearchSuggestions,
  incoming?: GroundingSearchSuggestions,
): GroundingSearchSuggestions | undefined {
  if (!incoming) return current;
  if (!current) return incoming;
  const queries = [...new Set([...current.queries, ...incoming.queries])].slice(0, 8);
  return {
    ...(incoming.renderedContent ?? current.renderedContent
      ? { renderedContent: incoming.renderedContent ?? current.renderedContent }
      : {}),
    queries,
    retrievedAt: incoming.retrievedAt || current.retrievedAt,
  };
}
