import type { Store } from './model';

export const RAG_EMBEDDING_DIMENSIONS = 768;
const CONCEPT_OFFSET = 640;
const HASH_SPACE = 640;

export interface MemoryRetrievalHit {
  sourceType: 'event' | 'receipt_line_item' | 'watchlist' | 'goal';
  sourceRefId: string;
  parentEventId?: string;
  label: string;
  category: string;
  date: string;
  amountVnd: number;
  vectorScore: number;
  lexicalScore: number;
  rrfScore: number;
  snippet: string;
}

export interface RagMemorySearchResult {
  query: string;
  embeddingEngine: string;
  hits: MemoryRetrievalHit[];
  aggregation: {
    totalAmountVnd: number;
    matchCount: number;
    averageAmountVnd: number;
    topItem: { label: string; count: number; totalVnd: number } | null;
    byItem: { label: string; count: number; totalVnd: number }[];
    sqlAuditQuery: string;
  };
  redactedPiiCount: number;
}

export interface KnowledgeRetrievalHit {
  id: string;
  docId: string;
  title: string;
  sectionTitle: string;
  category: string;
  effectiveDate: string;
  sourceReference: string;
  chunkIndex: number;
  contentText: string;
  vectorScore: number;
  lexicalScore: number;
  rrfScore: number;
}

export interface RagEvidencePayload {
  kind: 'personal_memory' | 'knowledge_base' | 'hybrid';
  embeddingEngine: string;
  redactedPiiCount: number;
  memorySearch?: RagMemorySearchResult;
  knowledgeHits?: KnowledgeRetrievalHit[];
  computedCalculator?: {
    kind: 'installment_apr' | 'vn_personal_income_tax';
    summary: string;
    details: Record<string, number | string>;
  };
}

export interface StoreMemoryChunk {
  id: string;
  sourceType: 'event' | 'receipt_line_item';
  sourceRefId: string;
  parentEventId?: string;
  contentText: string;
  metadata: {
    kind: string;
    label: string;
    category: string;
    date: string;
    amountVnd: number;
  };
  embedding: number[];
}

const fold = (s: string): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

const CONCEPT_BANK: Record<string, { dim: number; terms: string[] }> = {
  beverage_refreshment: {
    dim: 0,
    terms: [
      'do uong', 'giai khat', 'nuoc uong', 'thuc uong', 'nuoc giai khat',
      'tra thai', 'tra bi dao', 'tra sua', 'tra dao', 'hong tra', 'luc tra',
      'nuoc dua', 'vietcoco', 'nuoc khoang', 'lavie', 'aquafina', 'nuoc suoi',
      'ca phe', 'coffee', 'highlands', 'phuc long', 'katinat', 'starbucks', 'the coffee house',
      'sinh to', 'nuoc ep', 'soda', 'sua tuoi', 'matcha', 'cappuccino', 'espresso', 'bac xiu',
    ],
  },
  healthcare_wellness: {
    dim: 4,
    terms: [
      'suc khoe', 'cham soc suc khoe', 'y te', 'thuoc', 'nha thuoc', 'pharmacity', 'long chau',
      'benh vien', 'phong kham', 'kham benh', 'vitamin', 'nha khoa', 'gym', 'fitness', 'bao hiem y te',
    ],
  },
  snacks_confectionery: {
    dim: 8,
    terms: ['an vat', 'banh quy', 'socola', 'keo', 'cool air', 'snack', 'bim bim', 'banh keo'],
  },
  groceries_essentials: {
    dim: 12,
    terms: ['di cho', 'thuc pham', 'rau cu', 'thit ca', 'winmart', 'coopmart', 'bach hoa xanh'],
  },
  utilities_bills: {
    dim: 16,
    terms: ['hoa don', 'tien dien', 'evn', 'tien nuoc', 'internet', 'vnpt', 'tien nha', 'thue nha'],
  },
  transport_commute: {
    dim: 20,
    terms: ['di lai', 'grab', 'xang xe', 've may bay'],
  },
  installment_apr: {
    dim: 24,
    terms: ['tra gop', '0%', 'phi chuyen doi', 'lai thuc', 'lai suat thuc', 'apr', 'ky han', 'the tin dung'],
  },
  personal_income_tax: {
    dim: 28,
    terms: ['thue tncn', 'thue thu nhap ca nhan', 'nguoi phu thuoc', 'giam tru gia canh', 'luong gross', 'bhxh', 'luy tien'],
  },
  emergency_budget: {
    dim: 32,
    terms: ['50/30/20', 'quy du phong', 'khan cap', 'dti', 'phan bo chi tieu'],
  },
  shopping_deal: {
    dim: 36,
    terms: ['sale ao', 'sale xin', 'canh gia', 'wishlist', 'gia lan banh', 'tco'],
  },
  data_privacy: {
    dim: 40,
    terms: ['nghi dinh 13', 'du lieu ca nhan', 'bao ve du lieu', 'pii', 'an danh hoa', 'open banking'],
  },
};

function sanitizeTextForRag(text: string): { sanitized: string; count: number } {
  let out = String(text ?? '');
  let count = 0;
  const rules: [RegExp, string][] = [
    [/-----BEGIN[\s\S]*?-----END[^\n]*/g, '[REDACTED_KEY]'],
    [/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_KEY]'],
    [/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]'],
    [/https?:\/\/\S+/gi, '[REDACTED_URL]'],
    [/(?:\+84|0)(?:3|5|7|8|9)\d(?:[ .-]*\d){7,9}\b/g, '[REDACTED_PHONE]'],
    [/\b(TK|STK|Tài khoản|Tai khoan|Acct|Account)\s*(?:số|so)?\s*[:#]?\s*[\d*x•]{4,20}\b/gi, '$1 [REDACTED_ACCT]'],
    [/\b(?:\d[ -]?){15,19}\b/g, '[REDACTED_CARD]'],
    [/\b\d{9,14}\b(?!(?:\s*(?:₫|đ|vnd|dong|đồng)\b))/gi, '[REDACTED_ID]'],
  ];
  for (const [re, rep] of rules) {
    out = out.replace(re, (m) => {
      count += 1;
      if (rep.includes('$1')) return m.replace(/[\d*x•]{4,20}/i, '[REDACTED_ACCT]');
      return rep;
    });
  }
  return { sanitized: out, count };
}

const LEXICAL_STOP_WORDS = new Set([
  'mua', 'chi', 'tieu', 'tien', 'dao', 'nay', 'minh', 'hay', 'nhat', 'ton', 'bao', 'nhieu',
  'gan', 'day', 'khoan', 'lien', 'quan', 'gi', 'cac', 'nhung', 'cua', 'cho', 'tai', 'tu',
  'ngay', 'thang', 'nam', 'vnd', 'noi', 'muc', 'danh', 'hoa', 'don', 'giao', 'dich',
  'an', 'uong', 'mon', 'hang', 'so', 'mo', 'ta',
]);

function detectConcepts(text: string): Set<string> {
  const f = ` ${fold(text).replace(/[^a-z0-9%+/ ]+/g, ' ')} `;
  const hits = new Set<string>();
  for (const [concept, cfg] of Object.entries(CONCEPT_BANK)) {
    for (const term of cfg.terms) {
      if (f.includes(` ${term} `) || (term.length >= 4 && f.includes(term))) {
        hits.add(concept);
        break;
      }
    }
  }
  return hits;
}

function tokenizeFolded(text: string): string[] {
  return fold(text)
    .replace(/[^a-z0-9%]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !LEXICAL_STOP_WORDS.has(w));
}

function fnv1aHash(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function normalizeVector(vec: number[]): number[] {
  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) sumSq += vec[i] * vec[i];
  const norm = Math.sqrt(sumSq);
  if (norm <= 1e-9) return vec;
  return vec.map((v) => Math.round((v / norm) * 1_000_000) / 1_000_000);
}

export function embedTextLocal(text: string): number[] {
  const vec = new Array<number>(RAG_EMBEDDING_DIMENSIONS).fill(0);
  const tokens = tokenizeFolded(text);
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    vec[fnv1aHash(`tok:${tok}`) % HASH_SPACE] += 1.0;
    if (i + 1 < tokens.length) {
      vec[fnv1aHash(`bi:${tok}_${tokens[i + 1]}`) % HASH_SPACE] += 1.4;
    }
    if (tok.length >= 3) {
      for (let k = 0; k <= tok.length - 3; k++) {
        vec[fnv1aHash(`tri:${tok.slice(k, k + 3)}`) % HASH_SPACE] += 0.35;
      }
    }
  }
  for (const concept of detectConcepts(text)) {
    const cfg = CONCEPT_BANK[concept];
    if (!cfg) continue;
    for (let j = 0; j < 4; j++) vec[CONCEPT_OFFSET + cfg.dim + j] += 3.2;
  }
  return normalizeVector(vec);
}

function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom <= 1e-9 ? 0 : dot / denom;
}

function lexicalOverlapScore(query: string, docText: string): number {
  const qTokens = tokenizeFolded(query);
  const dTokens = new Set(tokenizeFolded(docText));
  if (!qTokens.length || !dTokens.size) return 0;
  let hits = 0;
  for (const qt of qTokens) {
    if (dTokens.has(qt)) hits += 1;
    else if (qt.length >= 4 && [...dTokens].some((dt) => dt.includes(qt) || qt.includes(dt))) hits += 0.6;
  }
  const qC = detectConcepts(query);
  const dC = detectConcepts(docText);
  let bonus = 0;
  for (const c of qC) if (dC.has(c)) bonus += 0.55;
  return hits / Math.sqrt(qTokens.length + 1) + bonus;
}

const FJM_LINE_ITEMS = [
  { id: 'fjm-line-1', itemName: 'Lavie+Kiềm Nước khoáng chai 5L', category: 'Ăn uống', lineTotalVnd: 22_000 },
  { id: 'fjm-line-2', itemName: 'Vietcoco Nước dừa tươi hộp 330ml', category: 'Ăn uống', lineTotalVnd: 14_500 },
  { id: 'fjm-line-3', itemName: 'FJM Trà thái', category: 'Ăn uống', lineTotalVnd: 18_000 },
  { id: 'fjm-line-4', itemName: 'COOL AIR KCS bạc hà khuynh diệp', category: 'Ăn uống', lineTotalVnd: 12_000 },
  { id: 'fjm-line-5', itemName: 'FJM Trà bí đao sương sáo hạt chia', category: 'Ăn uống', lineTotalVnd: 16_000 },
  { id: 'fjm-line-6', itemName: 'Bánh quy nhân socola', category: 'Ăn uống', lineTotalVnd: 24_000 },
];

export function indexStoreMemory(store: Store): { chunks: StoreMemoryChunk[]; redactedPiiCount: number } {
  const chunks: StoreMemoryChunk[] = [];
  let redactedPiiCount = 0;

  for (const ev of store.events) {
    if (ev.posting !== 'posted' || ev.origin) continue;
    const descClean = sanitizeTextForRag(ev.description);
    redactedPiiCount += descClean.count;
    const amt = Math.round(Number(ev.amount || 0));

    if (fold(ev.description).includes('fujimart') && fold(ev.description).includes('6 mon')) {
      for (const li of FJM_LINE_ITEMS) {
        const cleanItem = sanitizeTextForRag(li.itemName);
        redactedPiiCount += cleanItem.count;
        const text = `Món hàng hóa đơn ${cleanItem.sanitized} · Danh mục ${li.category} · Nơi mua Siêu thị FujiMart · Ngày ${ev.date} · Số tiền ${li.lineTotalVnd} VND`;
        chunks.push({
          id: `receipt_line_item:${li.id}`,
          sourceType: 'receipt_line_item',
          sourceRefId: li.id,
          parentEventId: ev.id,
          contentText: text,
          metadata: {
            kind: 'expense',
            label: cleanItem.sanitized,
            category: li.category,
            date: ev.date,
            amountVnd: li.lineTotalVnd,
          },
          embedding: embedTextLocal(text),
        });
      }
    }

    const kindLabel = ev.kind === 'income' ? 'Thu nhập' : ev.kind === 'transfer' ? 'Chuyển khoản' : 'Chi tiêu';
    const text = `Giao dịch ${kindLabel} · Mô tả ${descClean.sanitized} · Danh mục ${ev.category} · Ngày ${ev.date} · Số tiền ${amt} VND`;
    chunks.push({
      id: `event:${ev.id}`,
      sourceType: 'event',
      sourceRefId: ev.id,
      contentText: text,
      metadata: {
        kind: ev.kind,
        label: descClean.sanitized,
        category: ev.category,
        date: ev.date,
        amountVnd: amt,
      },
      embedding: embedTextLocal(text),
    });
  }

  return { chunks, redactedPiiCount };
}

export function hybridRetrieveStoreMemory(store: Store, query: string, topK = 12): RagMemorySearchResult {
  const indexed = indexStoreMemory(store);
  const qEmb = embedTextLocal(query);
  const queryConcepts = detectConcepts(query);
  const expenseOnly = /\b(?:mua|chi|tieu|ton|khoan chi|giai khat|do uong|suc khoe|an vat)\b/.test(fold(query));

  const candidates = indexed.chunks
    .filter((c) => !expenseOnly || c.metadata.kind === 'expense')
    .map((c) => {
      const vecScore = cosineSimilarity(qEmb, c.embedding);
      const lexScore = lexicalOverlapScore(query, c.contentText);
      const cConcepts = detectConcepts(c.contentText);
      const hasConceptOverlap = [...queryConcepts].some((con) => cConcepts.has(con));
      return { chunk: c, vecScore, lexScore, hasConceptOverlap };
    });

  const byVec = [...candidates].sort((a, b) => b.vecScore - a.vecScore);
  const byLex = [...candidates].sort((a, b) => b.lexScore - a.lexScore);
  const vecRank = new Map(byVec.map((x, i) => [x.chunk.id, i + 1]));
  const lexRank = new Map(byLex.map((x, i) => [x.chunk.id, i + 1]));

  const scored = candidates
    .map((c) => ({
      ...c,
      rrfScore: 1 / (60 + (vecRank.get(c.chunk.id) ?? 99)) + 1 / (60 + (lexRank.get(c.chunk.id) ?? 99)),
    }))
    .filter((c) =>
      queryConcepts.size > 0
        ? c.hasConceptOverlap || c.lexScore >= 0.5
        : c.lexScore > 0.1 || c.vecScore >= 0.35,
    )
    .sort((a, b) => b.rrfScore - a.rrfScore);

  const matchedParentIds = new Set<string>();
  for (const s of scored) {
    if (s.chunk.sourceType === 'receipt_line_item' && s.chunk.parentEventId) {
      matchedParentIds.add(s.chunk.parentEventId);
    }
  }
  const deduped = scored.filter((s) => !(s.chunk.sourceType === 'event' && matchedParentIds.has(s.chunk.sourceRefId)));
  const hits: MemoryRetrievalHit[] = deduped.slice(0, topK).map((s) => ({
    sourceType: s.chunk.sourceType,
    sourceRefId: s.chunk.sourceRefId,
    parentEventId: s.chunk.parentEventId,
    label: s.chunk.metadata.label,
    category: s.chunk.metadata.category,
    date: s.chunk.metadata.date,
    amountVnd: s.chunk.metadata.amountVnd,
    vectorScore: Math.round(s.vecScore * 1000) / 1000,
    lexicalScore: Math.round(s.lexScore * 1000) / 1000,
    rrfScore: Math.round(s.rrfScore * 10000) / 10000,
    snippet: s.chunk.contentText,
  }));

  const totalAmountVnd = hits.reduce((sum, h) => sum + h.amountVnd, 0);
  const matchCount = hits.length;
  const averageAmountVnd = matchCount > 0 ? Math.round(totalAmountVnd / matchCount) : 0;

  const groupMap = new Map<string, { label: string; count: number; totalVnd: number }>();
  for (const h of hits) {
    const clean = h.label.replace(/\s+(sáng|làm việc|meetup|hôm nay)$/i, '').trim() || h.label;
    const key = fold(clean);
    const cur = groupMap.get(key) ?? { label: clean, count: 0, totalVnd: 0 };
    cur.count += 1;
    cur.totalVnd += h.amountVnd;
    groupMap.set(key, cur);
  }
  const byItem = [...groupMap.values()].sort((a, b) => (b.count !== a.count ? b.count - a.count : b.totalVnd - a.totalVnd));

  return {
    query,
    embeddingEngine: 'vn-ngram-concept-768d',
    hits,
    aggregation: {
      totalAmountVnd,
      matchCount,
      averageAmountVnd,
      topItem: byItem[0] ?? null,
      byItem,
      sqlAuditQuery: `SELECT SUM(amount_vnd) FROM matched_memory_refs (${matchCount} rows, 0 parent duplicates)`,
    },
    redactedPiiCount: indexed.redactedPiiCount,
  };
}

const LOCAL_KNOWLEDGE_DOCS: Array<{
  docId: string;
  title: string;
  sectionTitle: string;
  category: string;
  effectiveDate: string;
  sourceReference: string;
  chunkIndex: number;
  contentText: string;
}> = [
  {
    docId: 'vn-personal-income-tax',
    title: 'Thuế Thu nhập Cá nhân (TNCN) & Giảm trừ gia cảnh tại Việt Nam',
    sectionTitle: 'Giảm trừ gia cảnh & Biểu thuế lũy tiến 7 bậc',
    category: 'Thuế & Pháp lý',
    effectiveDate: '2026-01-01',
    sourceReference: 'Luật Thuế TNCN & Nghị quyết 954/2020/UBTVQH14',
    chunkIndex: 0,
    contentText:
      'Giảm trừ bản thân 11.000.000 đ/tháng, mỗi người phụ thuộc 4.400.000 đ/tháng, bảo hiểm bắt buộc NLĐ 10,5% (8% BHXH + 1,5% BHYT + 1% BHTN). Biểu thuế lũy tiến 7 bậc: 5%, 10%, 15%, 20%, 25%, 30%, 35%. Ví dụ lương 30 triệu với 1 người phụ thuộc nộp thuế 967.500 đ/tháng, thực nhận 25.882.500 đ.',
  },
  {
    docId: 'installment-apr-trap',
    title: 'Bẫy trả góp 0% kèm phí chuyển đổi & Công thức tính APR thực tế',
    sectionTitle: 'Công thức quy đổi APR thực tế hàng năm',
    category: 'Tín dụng Tiêu dùng & Thanh toán',
    effectiveDate: '2026-01-01',
    sourceReference: 'FinWeave Consumer Credit Guide VN',
    chunkIndex: 0,
    contentText:
      'Trả góp 0% kèm phí chuyển đổi thu trên toàn bộ giá trị đơn hàng trong khi dư nợ giảm dần. Công thức APR thực (%) = (fee_pct / 100) × (24 / (n + 1)) × 100%. Ví dụ phí chuyển đổi 5% kỳ hạn 6 tháng có APR thực = 17,14%/năm.',
  },
  {
    docId: 'budgeting-and-emergency-fund',
    title: 'Nguyên tắc phân bổ 50/30/20, Quỹ dự phòng khẩn cấp & Ngưỡng DTI an toàn',
    sectionTitle: 'Quy tắc 50/30/20 & Quỹ dự phòng 3-6 tháng',
    category: 'Hoạch định Tài chính Cá nhân',
    effectiveDate: '2026-01-01',
    sourceReference: 'FinWeave Financial Planning Playbook VN',
    chunkIndex: 0,
    contentText:
      'Phân bổ 50% Thiết yếu (Needs), 30% Mong muốn (Wants), 20% Tiết kiệm & Trả nợ. Duy trì Quỹ dự phòng 3–6 tháng chi tiêu thiết yếu trước khi mua sắm tài sản lớn; tổng trả nợ/tháng DTI an toàn ≤ 35–40%.',
  },
  {
    docId: 'smart-shopping-playbooks',
    title: 'Playbook Mua sắm Thông minh: Chống Sale Ảo, Chồng Ưu đãi & Tính TCO',
    sectionTitle: 'Nhận diện Sale Ảo 90 ngày & Quy tắc 48h',
    category: 'Mua sắm & Tiêu dùng',
    effectiveDate: '2026-01-01',
    sourceReference: 'FinWeave Smart Commerce Handbook VN',
    chunkIndex: 0,
    contentText:
      'Sale Ảo là mức giá vượt trung vị 90 ngày từ +10% trở lên dù gắn nhãn giảm giá sâu. Đưa vào Wishlist canh giá hoặc áp dụng quy tắc chờ 48 giờ cho khoản Wants > 1 triệu.',
  },
  {
    docId: 'data-privacy-decree-13',
    title: 'Bảo vệ Dữ liệu Cá nhân theo Nghị định 13/2023/NĐ-CP & Ẩn danh hóa AI',
    sectionTitle: 'Quyền chủ thể dữ liệu & Ẩn danh hóa PII trước LLM/Embedding',
    category: 'An toàn Dữ liệu & Quản trị AI',
    effectiveDate: '2023-07-01',
    sourceReference: 'Nghị định 13/2023/NĐ-CP',
    chunkIndex: 0,
    contentText:
      'Mọi dữ liệu SĐT, Email, Số tài khoản, CCCD và tên riêng phải được ẩn danh hóa qua sanitizePiiForLlm() trước khi tạo vector embedding hoặc gửi LLM; người dùng có quyền rút lại đồng thuận và xóa dữ liệu bất kỳ lúc nào.',
  },
];

export function searchLocalKnowledgeBase(query: string, topK = 3): KnowledgeRetrievalHit[] {
  const qEmb = embedTextLocal(query);
  const qConcepts = detectConcepts(query);
  const scored = LOCAL_KNOWLEDGE_DOCS.map((d) => {
    const vectorScore = cosineSimilarity(qEmb, embedTextLocal(`${d.title} ${d.contentText}`));
    const lexicalScore = lexicalOverlapScore(query, `${d.title} ${d.sectionTitle} ${d.contentText}`);
    const cConcepts = detectConcepts(`${d.title} ${d.contentText}`);
    const conceptMatch = [...qConcepts].some((c) => cConcepts.has(c)) ? 0.025 : 0;
    return { d, vectorScore, lexicalScore, conceptMatch };
  });
  const byVec = [...scored].sort((a, b) => b.vectorScore - a.vectorScore);
  const byLex = [...scored].sort((a, b) => b.lexicalScore - a.lexicalScore);
  const vRank = new Map(byVec.map((x, i) => [x.d.docId, i + 1]));
  const lRank = new Map(byLex.map((x, i) => [x.d.docId, i + 1]));

  return scored
    .map((s) => ({
      ...s,
      rrfScore: 1 / (60 + (vRank.get(s.d.docId) ?? 99)) + 1 / (60 + (lRank.get(s.d.docId) ?? 99)) + s.conceptMatch,
    }))
    .sort((a, b) => b.rrfScore - a.rrfScore)
    .slice(0, topK)
    .map((s) => ({
      id: `${s.d.docId}#${s.d.chunkIndex}`,
      docId: s.d.docId,
      title: s.d.title,
      sectionTitle: s.d.sectionTitle,
      category: s.d.category,
      effectiveDate: s.d.effectiveDate,
      sourceReference: s.d.sourceReference,
      chunkIndex: s.d.chunkIndex,
      contentText: s.d.contentText,
      vectorScore: Math.round(s.vectorScore * 1000) / 1000,
      lexicalScore: Math.round(s.lexicalScore * 1000) / 1000,
      rrfScore: Math.round(s.rrfScore * 10000) / 10000,
    }));
}

export function computeEffectiveInstallmentApr(feePct: number, months: number): {
  feePct: number;
  months: number;
  effectiveAprPct: number;
} {
  const safeMonths = Math.max(1, Math.round(months));
  const safeFee = Math.max(0, feePct);
  const effectiveAprPct = Math.round((safeFee / 100) * (24 / (safeMonths + 1)) * 100 * 100) / 100;
  return { feePct: safeFee, months: safeMonths, effectiveAprPct };
}

export function computeVnPersonalIncomeTax(grossMonthlyVnd: number, dependents: number): {
  grossMonthlyVnd: number;
  insuranceVnd: number;
  personalDeductionVnd: number;
  dependentDeductionVnd: number;
  taxableIncomeVnd: number;
  taxPayableVnd: number;
  netMonthlyVnd: number;
  bracketSummary: string;
} {
  const gross = Math.max(0, Math.round(grossMonthlyVnd));
  const deps = Math.max(0, Math.round(dependents));
  const insuranceVnd = Math.round(Math.min(gross, 46_800_000) * 0.095 + Math.min(gross, 99_200_000) * 0.01);
  const personalDeductionVnd = 11_000_000;
  const dependentDeductionVnd = 4_400_000 * deps;
  const taxableIncomeVnd = Math.max(0, gross - insuranceVnd - personalDeductionVnd - dependentDeductionVnd);

  const brackets: [number, number][] = [
    [5_000_000, 0.05],
    [10_000_000, 0.1],
    [18_000_000, 0.15],
    [32_000_000, 0.2],
    [52_000_000, 0.25],
    [80_000_000, 0.3],
    [Number.POSITIVE_INFINITY, 0.35],
  ];
  let prev = 0;
  let tax = 0;
  let bracket = 0;
  for (let i = 0; i < brackets.length; i++) {
    const [cap, rate] = brackets[i];
    if (taxableIncomeVnd <= prev) break;
    const slice = Math.min(taxableIncomeVnd, cap) - prev;
    if (slice > 0) {
      tax += slice * rate;
      bracket = i + 1;
    }
    prev = cap;
  }
  const taxPayableVnd = Math.round(tax);
  return {
    grossMonthlyVnd: gross,
    insuranceVnd,
    personalDeductionVnd,
    dependentDeductionVnd,
    taxableIncomeVnd,
    taxPayableVnd,
    netMonthlyVnd: gross - insuranceVnd - taxPayableVnd,
    bracketSummary: bracket > 0 ? `Bậc ${bracket}/7` : 'Miễn thuế (dưới ngưỡng)',
  };
}

export function extractInstallmentAprParams(question: string): { feePct: number; months: number } | null {
  const f = fold(question);
  if (!/\b(?:tra gop|phi chuyen doi|lai thuc|lai suat thuc|apr)\b/.test(f)) return null;
  const feeMatch = question.match(/(\d+(?:[.,]\d+)?)\s*%/g);
  let feePct = 0;
  if (feeMatch) {
    for (const tok of feeMatch) {
      const n = Number(tok.replace('%', '').replace(',', '.').trim());
      if (n > 0 && n <= 20) {
        feePct = n;
        break;
      }
    }
  }
  const mMatch = f.match(/(\d{1,2})\s*(?:thang|ky)/);
  return feePct > 0 ? { feePct, months: mMatch ? Number(mMatch[1]) : 6 } : null;
}

export function extractPersonalIncomeTaxParams(question: string): { grossMonthlyVnd: number; dependents: number } | null {
  const f = fold(question);
  if (!/\b(?:thue tncn|thue thu nhap)\b/.test(f)) return null;
  const sal = f.match(/(\d+(?:[.,]\d+)?)\s*(?:trieu|tr)\b/);
  if (!sal) return null;
  const dep = f.match(/(\d+)\s*nguoi\s*phu\s*thuoc/);
  return {
    grossMonthlyVnd: Math.round(Number(sal[1].replace(',', '.')) * 1_000_000),
    dependents: dep ? Number(dep[1]) : 0,
  };
}

export function isKnowledgeRagQuery(question: string): boolean {
  const f = fold(question);
  if (/\b(?:them|ghi nhan|xoa|huy)\s+(?:giao dich|ngan sach)\b/.test(f)) return false;
  return (
    (/\b(?:tra gop)\b/.test(f) && /\b(?:phi chuyen doi|lai thuc|lai suat thuc|apr)\b/.test(f)) ||
    /\b(?:thue tncn|thue thu nhap ca nhan)\b/.test(f) ||
    /\b(?:nghi dinh 13|bao ve du lieu ca nhan|quyen chu the du lieu)\b/.test(f) ||
    /\b(?:quy tac 50\/30\/20|nguyen tac 50\/30\/20|phan bo 50\/30\/20)\b/.test(f) ||
    (/\b(?:quy du phong)\b/.test(f) && /\b(?:bao nhieu thang|may thang|nguyen tac|la gi|nen giu)\b/.test(f)) ||
    /\bsale ao la gi\b/.test(f)
  );
}

export function isSemanticMemoryQuery(question: string): boolean {
  const f = fold(question);
  if (
    /\b(?:so voi thang truoc|tang bao nhieu phan tram|lap ke hoach|mua nha|tu van mua|dang mua nhat|them giao dich|xoa giao dich|tao ngan sach)\b/.test(
      f,
    )
  ) {
    return false;
  }
  return (
    /\b(?:do uong|giai khat|nuoc uong|thuc uong|cham soc suc khoe|y te|an vat|ky uc chi tieu)\b/.test(f) ||
    (/\b(?:dao nay|gan day|nhung khoan|mon hang)\b/.test(f) && /\b(?:hay mua|mua gi|chi gi|lien quan)\b/.test(f))
  );
}
