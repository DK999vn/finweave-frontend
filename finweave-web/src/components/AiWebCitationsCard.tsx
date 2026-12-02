import { ExternalLink, Globe } from 'lucide-react';
import { parseSearchSuggestionLinks } from '../domain/grounding-suggestions';
import type { AiAgentResponse } from '../services/ai-agent';
import { Badge } from './ui';

export function GroundingSearchSuggestionsSection({ response }: { response: AiAgentResponse }) {
  const suggestions = response.groundingSearchSuggestions;
  const links = parseSearchSuggestionLinks(suggestions);
  if (!links.length) return null;

  const retrievedLabel = (() => {
    const raw = suggestions?.retrievedAt;
    if (!raw) return '';
    const ts = Date.parse(raw);
    if (!Number.isFinite(ts)) return '';
    return new Date(ts).toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  })();

  return (
    <div
      className="ai-search-suggestions"
      data-testid="grounding-search-suggestions"
      aria-label="Google Search Suggestions"
    >
      <div className="row between" style={{ gap: 8, flexWrap: 'wrap' }}>
        <span className="meta muted">Gợi ý tìm kiếm từ Google (Search Suggestions):</span>
        {retrievedLabel ? <span className="meta muted">Tra cứu lúc {retrievedLabel}</span> : null}
      </div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        {links.map((item) => (
          <a
            key={item.url}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="ai-suggestion-chip"
            data-testid="grounding-suggestion-chip"
          >
            <Globe size={12} />
            <span>{item.label}</span>
            <ExternalLink size={11} />
          </a>
        ))}
      </div>
    </div>
  );
}

/** Tên miền của nguồn web; null với đường dẫn trong app (VD "/transactions"). */
function citationHost(url: string): string | null {
  if (!/^https?:\/\//i.test(url)) return null;
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

export function AiWebCitationsCard({ response }: { response: AiAgentResponse }) {
  // Phản hồi 01/12/2026 (gọn như ChatGPT): không in lại câu trả lời; link sản phẩm đã nằm trên thẻ mua sắm.
  const productUrls = new Set((response.shoppingDecision?.products ?? []).map((p) => p.sourceUrl));
  const seenUrls = new Set<string>();
  const citations = (response.citations ?? []).filter((c) => {
    if (productUrls.has(c.url) || seenUrls.has(c.url)) return false;
    seenUrls.add(c.url);
    return true;
  });
  const suggestionLinks = parseSearchSuggestionLinks(response.groundingSearchSuggestions);
  const isWeb = response.mode === 'web_search';
  if (!citations.length && !suggestionLinks.length && !isWeb) return null;

  return (
    <div className="ai-sql-card ai-citations-card">
      <div className="row between" style={{ flexWrap: 'wrap', gap: 8 }}>
        <div className="row" style={{ gap: 8 }}>
          <Globe size={17} color="#0284c7" />
          <strong>{isWeb ? 'Nguồn tra cứu' : 'Nguồn'}</strong>
        </div>
        {isWeb ? <span className="meta muted">{response.model}</span> : null}
      </div>
      {citations.length > 0 ? (
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          {citations.map((c, idx) => {
            if (c.sourceType === 'knowledge_base') {
              return (
                <div key={`${c.url}-${idx}`} className="ai-rag-kb-pill">
                  <Badge tone="planned">[Tri thức FinWeave]</Badge>
                  <span>{c.title.replace(/^\[Tri thức FinWeave\]\s*/, '')}</span>
                  {c.effectiveDate ? <span className="meta muted">({c.effectiveDate})</span> : null}
                </div>
              );
            }
            const host = citationHost(c.url);
            return host ? (
              <a
                key={`${c.url}-${idx}`}
                href={c.url}
                target="_blank"
                rel="noopener noreferrer"
                className="ai-citation-link"
              >
                <Badge>{host}</Badge>
                <span>{c.title}</span>
                <ExternalLink size={12} />
              </a>
            ) : (
              <a key={`${c.url}-${idx}`} href={c.url} className="ai-citation-link">
                <Badge>Sổ của bạn</Badge>
                <span>{c.title}</span>
              </a>
            );
          })}
        </div>
      ) : isWeb ? (
        <p className="meta muted" style={{ margin: 0 }}>
          Chưa tra cứu được nguồn web lúc này; các con số cá nhân vẫn đọc từ sổ của bạn.
        </p>
      ) : null}
      <GroundingSearchSuggestionsSection response={response} />
    </div>
  );
}
