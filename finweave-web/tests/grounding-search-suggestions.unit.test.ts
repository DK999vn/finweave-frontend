import { describe, expect, it } from 'vitest';
import { parseSearchSuggestionLinks } from '../src/domain/grounding-suggestions';

describe('P0-10 Google Search Suggestions parser (CON-V04)', () => {
  it('extracts trusted Google Search links and strips tracking parameters', () => {
    const links = parseSearchSuggestionLinks({
      renderedContent:
        '<style>.x{color:red}</style><div class="chips">' +
        '<a href="https://vertexaisearch.cloud.google.com/grounding-api-redirect/token1?utm_source=test&aff_id=99">Lãi suất <b>Vietcombank</b></a>' +
        '<a href="https://www.google.com/search?q=gia+vang+sjc&utm_medium=cpc">Giá vàng SJC hôm nay</a>' +
        '</div>',
      queries: ['fallback query'],
      retrievedAt: '2026-11-29T10:00:00Z',
    });

    expect(links).toHaveLength(2);
    expect(links[0].label).toBe('Lãi suất Vietcombank');
    expect(links[0].url).toBe('https://vertexaisearch.cloud.google.com/grounding-api-redirect/token1');
    expect(links[1].label).toBe('Giá vàng SJC hôm nay');
    expect(links[1].url).toBe('https://www.google.com/search?q=gia+vang+sjc');
  });

  it('rejects XSS javascript: URLs and untrusted hosts, falling back safely to queries', () => {
    const links = parseSearchSuggestionLinks({
      renderedContent:
        '<script>alert(1)</script>' +
        '<a href="javascript:alert(1)">XSS</a>' +
        '<a href="https://evil.example.com/phish">Phish</a>',
      queries: ['lãi suất gửi tiết kiệm', 'tỷ giá usd vietcombank'],
      retrievedAt: '2026-11-29T10:00:00Z',
    });

    expect(links).toEqual([
      { label: 'lãi suất gửi tiết kiệm', url: 'https://www.google.com/search?q=l%C3%A3i%20su%E1%BA%A5t%20g%E1%BB%ADi%20ti%E1%BA%BFt%20ki%E1%BB%87m' },
      { label: 'tỷ giá usd vietcombank', url: 'https://www.google.com/search?q=t%E1%BB%B7%20gi%C3%A1%20usd%20vietcombank' },
    ]);
  });

  it('returns empty array when grounding was not used', () => {
    expect(parseSearchSuggestionLinks(undefined)).toEqual([]);
    expect(parseSearchSuggestionLinks({ queries: [], retrievedAt: '2026-11-29T10:00:00Z' })).toEqual([]);
  });
});
