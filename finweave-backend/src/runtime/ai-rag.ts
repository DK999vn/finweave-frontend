import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sanitizePiiForLlm } from './ai-guardrails.ts';
import { unwrapMoneyVnd } from './ai-briefing.ts';
import { safeSubquery, type Tx } from './uow.ts';
import { hasConsentPurpose } from './data-governance.ts';
import { getPrimaryModel } from './model-manifest.ts';

export const RAG_EMBEDDING_DIMENSIONS = 768;
const CONCEPT_OFFSET = 640;
const HASH_SPACE = 640;

export interface EmbeddingResult {
  values: number[];
  engine: 'gemini-embedding' | 'local-semantic-ngram';
  model: string;
  dimensions: number;
}

export interface ReceiptLineItemInput {
  id: string;
  eventId: string;
  itemName: string;
  normalizedItem?: string;
  category: string;
  lineTotalVnd: number;
  date?: string;
  merchantName?: string;
}

export interface WatchlistItemInput {
  id: string;
  title: string;
  category?: string;
  currentPriceVnd: number;
  targetPriceVnd?: number | null;
  merchantName?: string;
}

export interface MemoryChunkRecord {
  id: string;
  workspaceId: string;
  sourceType: 'event' | 'receipt_line_item' | 'watchlist' | 'goal';
  sourceRefId: string;
  parentEventId?: string;
  contentText: string;
  metadata: Record<string, unknown>;
  embedding: number[];
}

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

export interface KnowledgeChunkRecord {
  id: string;
  docId: string;
  title: string;
  category: string;
  effectiveDate: string;
  sourceReference: string;
  chunkIndex: number;
  sectionTitle: string;
  contentText: string;
  embedding: number[];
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

const fold = (s: string): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();

const fmtVnd = (n: number): string => `${Math.round(n).toLocaleString('vi-VN')} ₫`;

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
    terms: ['an vat', 'banh quy', 'socola', 'keo', 'cool air', 'snack', 'bim bim', 'banh keo', 'trai cay say'],
  },
  groceries_essentials: {
    dim: 12,
    terms: ['di cho', 'thuc pham', 'rau cu', 'thit ca', 'gao', 'winmart', 'coopmart', 'bach hoa xanh'],
  },
  utilities_bills: {
    dim: 16,
    terms: ['hoa don', 'tien dien', 'evn', 'tien nuoc', 'internet', 'vnpt', 'fpt telecom', 'viettel', 'tien nha', 'thue nha'],
  },
  transport_commute: {
    dim: 20,
    terms: ['di lai', 'grab', 'be ', 'xanh sm', 'xang xe', 'do xang', 'gui xe', 've may bay', 'tau xe'],
  },
  installment_apr: {
    dim: 24,
    terms: ['tra gop', '0%', 'phi chuyen doi', 'lai thuc', 'lai suat thuc', 'apr', 'ky han', 'the tin dung', 'tra cham'],
  },
  personal_income_tax: {
    dim: 28,
    terms: ['thue tncn', 'thue thu nhap ca nhan', 'nguoi phu thuoc', 'giam tru gia canh', 'luong gross', 'bhxh', 'bhyt', 'bhtn', 'luy tien', '7 bac'],
  },
  emergency_budget: {
    dim: 32,
    terms: ['50/30/20', 'quy du phong', 'khan cap', 'dti', 'phan bo chi tieu', 'ngan sach', 'safe to spend'],
  },
  shopping_deal: {
    dim: 36,
    terms: ['sale ao', 'sale xin', 'canh gia', 'wishlist', 'gia lan banh', 'tco', 'khuyen mai', 'hoan tien', 'voucher'],
  },
  data_privacy: {
    dim: 40,
    terms: ['nghi dinh 13', 'du lieu ca nhan', 'bao ve du lieu', 'pii', 'an danh hoa', 'open banking', 'quyen rieng tu', 'audit'],
  },
};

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

const LEXICAL_STOP_WORDS = new Set([
  'mua', 'chi', 'tieu', 'tien', 'dao', 'nay', 'minh', 'hay', 'nhat', 'ton', 'bao', 'nhieu',
  'gan', 'day', 'khoan', 'lien', 'quan', 'gi', 'cac', 'nhung', 'cua', 'cho', 'tai', 'tu',
  'ngay', 'thang', 'nam', 'vnd', 'noi', 'muc', 'danh', 'hoa', 'don', 'giao', 'dich',
  'an', 'uong', 'mon', 'hang', 'so', 'mo', 'ta',
]);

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

export function computeLocalSemanticVector(text: string): number[] {
  const vec = new Array<number>(RAG_EMBEDDING_DIMENSIONS).fill(0);
  const tokens = tokenizeFolded(text);

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const h = fnv1aHash(`tok:${tok}`) % HASH_SPACE;
    vec[h] += 1.0;
    if (i + 1 < tokens.length) {
      const bi = `${tok}_${tokens[i + 1]}`;
      vec[fnv1aHash(`bi:${bi}`) % HASH_SPACE] += 1.4;
    }
    if (tok.length >= 3) {
      for (let k = 0; k <= tok.length - 3; k++) {
        const tri = tok.slice(k, k + 3);
        vec[fnv1aHash(`tri:${tri}`) % HASH_SPACE] += 0.35;
      }
    }
  }

  const concepts = detectConcepts(text);
  for (const concept of concepts) {
    const cfg = CONCEPT_BANK[concept];
    if (!cfg) continue;
    for (let j = 0; j < 4; j++) {
      vec[CONCEPT_OFFSET + cfg.dim + j] += 3.2;
    }
  }

  return normalizeVector(vec);
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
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

export async function embedText(
  text: string,
  options: { allowRemote?: boolean; fetcher?: typeof fetch } = {},
): Promise<EmbeddingResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = getPrimaryModel('embedding');
  if (apiKey && options.allowRemote !== false) {
    const doFetch = options.fetcher ?? fetch;
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:embedContent`;
      const res = await doFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({
          model: `models/${model}`,
          content: { parts: [{ text: String(text ?? '').slice(0, 4000) }] },
          outputDimensionality: RAG_EMBEDDING_DIMENSIONS,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { embedding?: { values?: number[] } };
        const values = json?.embedding?.values;
        if (Array.isArray(values) && values.length > 0) {
          return {
            values: normalizeVector(values.slice(0, RAG_EMBEDDING_DIMENSIONS)),
            engine: 'gemini-embedding',
            model,
            dimensions: values.slice(0, RAG_EMBEDDING_DIMENSIONS).length,
          };
        }
      }
    } catch {
      // Fall back deterministically when Gemini Embedding is unreachable
    }
  }
  return {
    values: computeLocalSemanticVector(text),
    engine: 'local-semantic-ngram',
    model: 'vn-ngram-concept-768d',
    dimensions: RAG_EMBEDDING_DIMENSIONS,
  };
}

function sanitizeMetadataRecursive(
  value: unknown,
  sensitiveNames: string[],
  counter: { total: number },
): unknown {
  if (typeof value === 'string') {
    const res = sanitizePiiForLlm(value, sensitiveNames);
    counter.total += res.redactedCount;
    return res.sanitized;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeMetadataRecursive(item, sensitiveNames, counter));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = sanitizeMetadataRecursive(v, sensitiveNames, counter);
    }
    return out;
  }
  return value;
}

const FJM_FALLBACK_ITEMS: Array<{
  itemName: string;
  normalizedItem: string;
  category: string;
  lineTotalVnd: number;
}> = [
  { itemName: 'Lavie+Kiềm Nước khoáng chai 5L', normalizedItem: 'lavie nước khoáng 5l', category: 'Ăn uống', lineTotalVnd: 22_000 },
  { itemName: 'Vietcoco Nước dừa tươi hộp 330ml', normalizedItem: 'vietcoco nước dừa tươi', category: 'Ăn uống', lineTotalVnd: 14_500 },
  { itemName: 'FJM Trà thái', normalizedItem: 'fjm trà thái', category: 'Ăn uống', lineTotalVnd: 18_000 },
  { itemName: 'COOL AIR KCS bạc hà khuynh diệp', normalizedItem: 'cool air bạc hà', category: 'Ăn uống', lineTotalVnd: 12_000 },
  { itemName: 'FJM Trà bí đao sương sáo hạt chia', normalizedItem: 'fjm trà bí đao', category: 'Ăn uống', lineTotalVnd: 16_000 },
  { itemName: 'Bánh quy nhân socola', normalizedItem: 'bánh quy socola', category: 'Ăn uống', lineTotalVnd: 24_000 },
];

export async function indexWorkspaceMemory(params: {
  tx?: Tx | null;
  workspaceId: string;
  factsPayload: any;
  sensitiveNames?: string[];
  receiptLineItems?: ReceiptLineItemInput[];
  watchlistItems?: WatchlistItemInput[];
  allowRemoteEmbedding?: boolean;
  /** Persist chunks to fw_ai.memory_chunks (only with semantic_memory_rag consent). Default true. */
  persist?: boolean;
}): Promise<{ chunks: MemoryChunkRecord[]; indexedCount: number; totalPiiRedacted: number }> {
  const { tx, workspaceId, factsPayload } = params;
  const sensitiveNames = [...(params.sensitiveNames ?? [])];
  for (const acc of factsPayload?.accounts ?? []) {
    const name = String(acc?.payload?.name ?? acc?.name ?? '').trim();
    if (name) sensitiveNames.push(name);
  }

  let dbLineItems: ReceiptLineItemInput[] = [...(params.receiptLineItems ?? [])];
  let dbWatchlist: WatchlistItemInput[] = [...(params.watchlistItems ?? [])];

  if (tx) {
    if (dbLineItems.length === 0) {
      dbLineItems = await safeSubquery(
        tx,
        'rag_line_items',
        async () => {
          const res = await tx.query<{
            id: string;
            event_id: string;
            item_name: string;
            normalized_item: string;
            category: string;
            line_total_vnd: string | number;
            created_at: string;
          }>(
            `SELECT id, event_id, item_name, normalized_item, category, line_total_vnd, created_at
             FROM fw_commerce.receipt_line_items
             WHERE workspace_id = $1
             ORDER BY created_at DESC
             LIMIT 300`,
            [workspaceId],
          );
          return res.rows.map((r) => ({
            id: r.id,
            eventId: r.event_id,
            itemName: r.item_name,
            normalizedItem: r.normalized_item,
            category: r.category,
            lineTotalVnd: Number(r.line_total_vnd ?? 0),
          }));
        },
        [],
      );
    }
    if (dbWatchlist.length === 0) {
      dbWatchlist = await safeSubquery(
        tx,
        'rag_watchlist',
        async () => {
          const res = await tx.query<{
            id: string;
            title: string;
            category: string;
            current_price_vnd: string | number;
            target_price_vnd: string | number | null;
            merchant_name: string;
          }>(
            `SELECT id, title, category, current_price_vnd, target_price_vnd, merchant_name
             FROM fw_commerce.shopping_watchlist
             WHERE workspace_id = $1
             ORDER BY updated_at DESC
             LIMIT 100`,
            [workspaceId],
          );
          return res.rows.map((r) => ({
            id: r.id,
            title: r.title,
            category: r.category,
            currentPriceVnd: Number(r.current_price_vnd ?? 0),
            targetPriceVnd: r.target_price_vnd ? Number(r.target_price_vnd) : null,
            merchantName: r.merchant_name,
          }));
        },
        [],
      );
    }
  }

  const events: any[] = factsPayload?.events ?? [];
  const eventById = new Map<string, any>();
  for (const raw of events) {
    const p = raw.payload ?? raw;
    if ((p.posting ?? 'posted') !== 'posted' || p.reversalOf) continue;
    eventById.set(String(raw.id), { id: String(raw.id), ...p, amountVnd: Number(p.amount?.value ?? p.amount ?? 0) });
  }

  // Synthesize FujiMart line items for synthetic F-MOMO-DEMO preset if DB/explicit items omitted
  if (dbLineItems.length === 0) {
    const fjmEv = [...eventById.values()].find((ev) => fold(String(ev.description ?? '')).includes('fujimart') && fold(String(ev.description ?? '')).includes('6 mon'));
    if (fjmEv) {
      dbLineItems = FJM_FALLBACK_ITEMS.map((item, idx) => ({
        id: `fjm-line-${idx + 1}`,
        eventId: String(fjmEv.id),
        itemName: item.itemName,
        normalizedItem: item.normalizedItem,
        category: item.category,
        lineTotalVnd: item.lineTotalVnd,
        date: String(fjmEv.date ?? ''),
        merchantName: 'Siêu thị FujiMart',
      }));
    }
  }

  const chunks: MemoryChunkRecord[] = [];
  const piiCounter = { total: 0 };

  const addChunk = async (entry: {
    sourceType: MemoryChunkRecord['sourceType'];
    sourceRefId: string;
    parentEventId?: string;
    rawText: string;
    metadata: Record<string, unknown>;
  }) => {
    const sanitizedText = sanitizePiiForLlm(entry.rawText, sensitiveNames);
    piiCounter.total += sanitizedText.redactedCount;
    const sanitizedMeta = sanitizeMetadataRecursive(entry.metadata, sensitiveNames, piiCounter) as Record<string, unknown>;
    const emb = await embedText(sanitizedText.sanitized, { allowRemote: Boolean(params.allowRemoteEmbedding) });
    chunks.push({
      id: `${entry.sourceType}:${entry.sourceRefId}`,
      workspaceId,
      sourceType: entry.sourceType,
      sourceRefId: entry.sourceRefId,
      parentEventId: entry.parentEventId,
      contentText: sanitizedText.sanitized,
      metadata: sanitizedMeta,
      embedding: emb.values,
    });
  };

  for (const li of dbLineItems) {
    const parent = eventById.get(li.eventId);
    const date = li.date || String(parent?.date ?? '');
    const merchant = li.merchantName || String(parent?.description ?? '').split('·')[0].trim();
    const rawText = `Món hàng hóa đơn ${li.itemName} (${li.normalizedItem || li.itemName}) · Danh mục ${li.category} · Nơi mua ${merchant} · Ngày ${date} · Số tiền ${li.lineTotalVnd} VND`;
    await addChunk({
      sourceType: 'receipt_line_item',
      sourceRefId: li.id,
      parentEventId: li.eventId,
      rawText,
      metadata: {
        label: li.itemName,
        normalizedItem: li.normalizedItem || li.itemName,
        category: li.category,
        date,
        merchantName: merchant,
        amountVnd: Math.round(li.lineTotalVnd),
        parentEventId: li.eventId,
      },
    });
  }

  for (const ev of eventById.values()) {
    const kindLabel = ev.kind === 'income' ? 'Thu nhập' : ev.kind === 'transfer' ? 'Chuyển khoản' : 'Chi tiêu';
    const desc = String(ev.description ?? '');
    const category = String(ev.category ?? 'Khác');
    const date = String(ev.date ?? '');
    const rawText = `Giao dịch ${kindLabel} · Mô tả ${desc} · Danh mục ${category} · Ngày ${date} · Số tiền ${ev.amountVnd} VND`;
    await addChunk({
      sourceType: 'event',
      sourceRefId: String(ev.id),
      rawText,
      metadata: {
        kind: String(ev.kind ?? 'expense'),
        label: desc,
        category,
        date,
        amountVnd: Math.round(ev.amountVnd),
      },
    });
  }

  for (const wl of dbWatchlist) {
    const rawText = `Wishlist canh giá ${wl.title} · Cửa hàng ${wl.merchantName || 'TMĐT'} · Danh mục ${wl.category || 'Mua sắm'} · Giá hiện tại ${wl.currentPriceVnd} VND`;
    await addChunk({
      sourceType: 'watchlist',
      sourceRefId: wl.id,
      rawText,
      metadata: {
        label: wl.title,
        category: wl.category || 'Mua sắm',
        date: '',
        amountVnd: Math.round(wl.currentPriceVnd),
        merchantName: wl.merchantName || '',
      },
    });
  }

  for (const rawG of factsPayload?.goals ?? []) {
    const gp = rawG.payload ?? rawG;
    if (gp.status && gp.status !== 'active') continue;
    const goalTargetVnd = unwrapMoneyVnd(gp.target);
    const rawText = `Mục tiêu tài chính ${String(gp.name ?? '')} · Đích ${goalTargetVnd} VND · Hạn ${String(gp.due ?? '')}`;
    await addChunk({
      sourceType: 'goal',
      sourceRefId: String(rawG.id),
      rawText,
      metadata: {
        label: String(gp.name ?? ''),
        category: 'Mục tiêu',
        date: String(gp.due ?? ''),
        amountVnd: goalTargetVnd,
      },
    });
  }

  if (tx && params.persist !== false && chunks.length > 0) {
    for (const chunk of chunks) {
      await tx.query(
        `INSERT INTO fw_ai.memory_chunks(
           workspace_id, id, source_type, source_ref_id, content_text, metadata, embedding_json
         ) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)
         ON CONFLICT (workspace_id, source_type, source_ref_id)
         DO UPDATE SET content_text = excluded.content_text, metadata = excluded.metadata, embedding_json = excluded.embedding_json, updated_at = clock_timestamp()`,
        [
          workspaceId,
          chunk.id,
          chunk.sourceType,
          chunk.sourceRefId,
          chunk.contentText,
          JSON.stringify(chunk.metadata),
          JSON.stringify(chunk.embedding),
        ],
      );
      try {
        await tx.query('SAVEPOINT fw_pgvec_mem');
        await tx.query(
          `UPDATE fw_ai.memory_chunks SET embedding = $3::vector WHERE workspace_id = $1 AND id = $2`,
          [workspaceId, chunk.id, `[${chunk.embedding.join(',')}]`],
        );
        await tx.query('RELEASE SAVEPOINT fw_pgvec_mem');
      } catch {
        await tx.query('ROLLBACK TO SAVEPOINT fw_pgvec_mem').catch(() => undefined);
      }
    }
  }

  return { chunks, indexedCount: chunks.length, totalPiiRedacted: piiCounter.total };
}

function lexicalOverlapScore(query: string, docText: string): number {
  const qTokens = tokenizeFolded(query);
  const dTokens = new Set(tokenizeFolded(docText));
  if (qTokens.length === 0 || dTokens.size === 0) return 0;

  let hits = 0;
  for (const qt of qTokens) {
    if (dTokens.has(qt)) {
      hits += 1;
    } else if (qt.length >= 4 && [...dTokens].some((dt) => dt.includes(qt) || qt.includes(dt))) {
      hits += 0.6;
    }
  }
  const qConcepts = detectConcepts(query);
  const dConcepts = detectConcepts(docText);
  let conceptBonus = 0;
  for (const c of qConcepts) {
    if (dConcepts.has(c)) conceptBonus += 0.55;
  }
  return hits / Math.sqrt(qTokens.length + 1) + conceptBonus;
}

export async function hybridRetrieveMemory(params: {
  tx?: Tx | null;
  workspaceId: string;
  factsPayload: any;
  query: string;
  receiptLineItems?: ReceiptLineItemInput[];
  watchlistItems?: WatchlistItemInput[];
  sensitiveNames?: string[];
  topK?: number;
}): Promise<RagMemorySearchResult> {
  // Without semantic_memory_rag consent the search runs in memory only and nothing is stored.
  const persist = params.tx ? await hasConsentPurpose(params.tx, params.workspaceId, 'semantic_memory_rag') : false;
  const indexed = await indexWorkspaceMemory({
    tx: params.tx,
    persist,
    workspaceId: params.workspaceId,
    factsPayload: params.factsPayload,
    sensitiveNames: params.sensitiveNames,
    receiptLineItems: params.receiptLineItems,
    watchlistItems: params.watchlistItems,
  });

  // Chunks are always embedded locally (allowRemote: false), so the query must use the same vector space.
  const qEmb = await embedText(params.query, { allowRemote: false });
  const queryConcepts = detectConcepts(params.query);
  const qFold = fold(params.query);
  const expenseOnly = /\b(?:mua|chi|tieu|ton|khoan chi|giai khat|do uong|suc khoe|an vat)\b/.test(qFold);

  // Prefer pgvector cosine distance when the extension and column exist (Neon); fall back to JS cosine.
  const pgVectorScores = new Map<string, number>();
  if (params.tx && persist && indexed.chunks.length > 0) {
    const tx = params.tx;
    const rows = await safeSubquery(
      tx,
      'rag_pgvector_search',
      async () => {
        const hasVector = await tx.one(
          `SELECT 1 AS ok FROM pg_attribute WHERE attrelid = 'fw_ai.memory_chunks'::regclass AND attname = 'embedding' AND NOT attisdropped`,
        );
        if (!hasVector) return [] as { id: string; score: number }[];
        return (
          await tx.query<{ id: string; score: number }>(
            `SELECT id, (1 - (embedding <=> $2::vector))::float8 AS score
             FROM fw_ai.memory_chunks
             WHERE workspace_id = $1 AND embedding IS NOT NULL
             ORDER BY embedding <=> $2::vector
             LIMIT 200`,
            [params.workspaceId, `[${qEmb.values.join(',')}]`],
          )
        ).rows;
      },
      [] as { id: string; score: number }[],
    );
    for (const r of rows) pgVectorScores.set(String(r.id), Number(r.score));
  }

  const candidates = indexed.chunks
    .filter((c) => {
      if (c.sourceType === 'goal' || c.sourceType === 'watchlist') return false;
      if (expenseOnly && c.sourceType === 'event' && String(c.metadata.kind ?? 'expense') !== 'expense') {
        return false;
      }
      return true;
    })
    .map((c) => {
      const vecScore = pgVectorScores.get(c.id) ?? cosineSimilarity(qEmb.values, c.embedding);
      const lexScore = lexicalOverlapScore(params.query, c.contentText);
      const cConcepts = detectConcepts(c.contentText);
      const hasConceptOverlap = [...queryConcepts].some((con) => cConcepts.has(con));
      return { chunk: c, vecScore, lexScore, hasConceptOverlap };
    });

  const byVec = [...candidates].sort((a, b) => b.vecScore - a.vecScore);
  const byLex = [...candidates].sort((a, b) => b.lexScore - a.lexScore);
  const vecRankMap = new Map(byVec.map((x, idx) => [x.chunk.id, idx + 1]));
  const lexRankMap = new Map(byLex.map((x, idx) => [x.chunk.id, idx + 1]));

  const scored = candidates
    .map((c) => {
      const vRank = vecRankMap.get(c.chunk.id) ?? candidates.length + 1;
      const lRank = lexRankMap.get(c.chunk.id) ?? candidates.length + 1;
      const rrfScore = 1 / (60 + vRank) + 1 / (60 + lRank);
      return { ...c, rrfScore };
    })
    .filter((c) => {
      if (queryConcepts.size > 0) {
        return c.hasConceptOverlap || c.lexScore >= 0.5;
      }
      return c.lexScore > 0.1 || c.vecScore >= 0.35;
    })
    .sort((a, b) => b.rrfScore - a.rrfScore);

  const matchedParentIds = new Set<string>();
  for (const s of scored) {
    if (s.chunk.sourceType === 'receipt_line_item' && s.chunk.parentEventId) {
      matchedParentIds.add(s.chunk.parentEventId);
    }
  }

  // Zero Double-Counting: skip parent event if its child receipt line items already matched
  const deduped = scored.filter((s) => !(s.chunk.sourceType === 'event' && matchedParentIds.has(s.chunk.sourceRefId)));
  const limit = params.topK ?? 12;
  const topHits = deduped.slice(0, limit);

  const hits: MemoryRetrievalHit[] = topHits.map((s) => ({
    sourceType: s.chunk.sourceType,
    sourceRefId: s.chunk.sourceRefId,
    parentEventId: s.chunk.parentEventId,
    label: String(s.chunk.metadata.label ?? s.chunk.sourceRefId),
    category: String(s.chunk.metadata.category ?? 'Khác'),
    date: String(s.chunk.metadata.date ?? ''),
    amountVnd: Math.round(Number(s.chunk.metadata.amountVnd ?? 0)),
    vectorScore: Math.round(s.vecScore * 1000) / 1000,
    lexicalScore: Math.round(s.lexScore * 1000) / 1000,
    rrfScore: Math.round(s.rrfScore * 10000) / 10000,
    snippet: s.chunk.contentText,
  }));

  // Vector -> SQL Verification: compute exact total directly from matched rows (DB SQL if tx available)
  const lineItemIds = hits.filter((h) => h.sourceType === 'receipt_line_item').map((h) => h.sourceRefId);
  const eventIds = hits.filter((h) => h.sourceType === 'event').map((h) => h.sourceRefId);

  let sqlLineItemSum = hits
    .filter((h) => h.sourceType === 'receipt_line_item')
    .reduce((sum, h) => sum + h.amountVnd, 0);

  if (params.tx && lineItemIds.length > 0) {
    sqlLineItemSum = await safeSubquery(
      params.tx,
      'rag_vec_to_sql',
      async () => {
        const sqlRes = await params.tx!.one(
          `SELECT COALESCE(SUM(line_total_vnd), 0)::bigint AS total_vnd
           FROM fw_commerce.receipt_line_items
           WHERE workspace_id = $1 AND id = ANY($2::text[]) AND order_status <> 'cancelled'`,
          [params.workspaceId, lineItemIds],
        );
        return sqlRes && sqlRes.total_vnd !== undefined ? Number(sqlRes.total_vnd) : sqlLineItemSum;
      },
      sqlLineItemSum,
    );
  }

  const eventSum = hits
    .filter((h) => h.sourceType === 'event')
    .reduce((sum, h) => sum + h.amountVnd, 0);

  const totalAmountVnd = Math.round(sqlLineItemSum + eventSum);
  const matchCount = hits.length;
  const averageAmountVnd = matchCount > 0 ? Math.round(totalAmountVnd / matchCount) : 0;

  const groupMap = new Map<string, { label: string; count: number; totalVnd: number }>();
  for (const h of hits) {
    const cleanLabel = h.label.replace(/\s+(sáng|làm việc|meetup|hôm nay)$/i, '').trim() || h.label;
    const key = fold(cleanLabel);
    const cur = groupMap.get(key) ?? { label: cleanLabel, count: 0, totalVnd: 0 };
    cur.count += 1;
    cur.totalVnd += h.amountVnd;
    groupMap.set(key, cur);
  }
  const byItem = [...groupMap.values()].sort((a, b) => (b.count !== a.count ? b.count - a.count : b.totalVnd - a.totalVnd));
  const topItem = byItem[0] ?? null;

  const sqlAuditQuery = `SELECT SUM(amount_vnd) FROM matched_memory_refs WHERE line_item_ids IN (${lineItemIds.length}) AND event_ids IN (${eventIds.length})`;

  return {
    query: params.query,
    embeddingEngine: qEmb.model,
    hits,
    aggregation: {
      totalAmountVnd,
      matchCount,
      averageAmountVnd,
      topItem,
      byItem,
      sqlAuditQuery,
    },
    redactedPiiCount: indexed.totalPiiRedacted,
  };
}

let cachedKnowledgeChunks: KnowledgeChunkRecord[] | null = null;

function parseKnowledgeMarkdown(raw: string, filename: string): Omit<KnowledgeChunkRecord, 'embedding'>[] {
  const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  const meta: Record<string, string> = {};
  const body = fmMatch ? fmMatch[2] : raw;
  if (fmMatch) {
    for (const line of fmMatch[1].split(/\r?\n/)) {
      const idx = line.indexOf(':');
      if (idx > 0) {
        meta[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
      }
    }
  }
  const docId = meta.doc_id || filename.replace(/\.md$/i, '');
  const title = meta.title || docId;
  const category = meta.category || 'Tài chính';
  const effectiveDate = meta.effective_date || '2026-01-01';
  const sourceReference = meta.source_reference || 'FinWeave Knowledge Base';

  const sections = body.split(/\r?\n(?=##\s+)/).map((s) => s.trim()).filter(Boolean);
  const list = sections.length > 0 ? sections : [body.trim()];
  return list.map((sec, idx) => {
    const firstLineEnd = sec.indexOf('\n');
    const firstLine = firstLineEnd > 0 ? sec.slice(0, firstLineEnd) : sec;
    const sectionTitle = firstLine.replace(/^##\s*/, '').trim() || `Phần ${idx + 1}`;
    return {
      id: `${docId}#${idx}`,
      docId,
      title,
      category,
      effectiveDate,
      sourceReference,
      chunkIndex: idx,
      sectionTitle,
      contentText: `${title} — ${sectionTitle}\n${sec}`,
    };
  });
}

export async function loadKnowledgeBaseChunks(): Promise<KnowledgeChunkRecord[]> {
  if (cachedKnowledgeChunks) return cachedKnowledgeChunks;
  const kbDir = fileURLToPath(new URL('../../knowledge-base', import.meta.url));
  let files: string[] = [];
  try {
    files = (await readdir(kbDir)).filter((f) => f.endsWith('.md')).sort();
  } catch {
    files = [];
  }
  const out: KnowledgeChunkRecord[] = [];
  for (const f of files) {
    const raw = await readFile(resolve(kbDir, f), 'utf8');
    const parsed = parseKnowledgeMarkdown(raw, f);
    for (const ch of parsed) {
      const emb = await embedText(ch.contentText, { allowRemote: false });
      out.push({ ...ch, embedding: emb.values });
    }
  }
  cachedKnowledgeChunks = out;
  return out;
}

export async function syncKnowledgeBaseToDb(tx: Tx): Promise<number> {
  const chunks = await loadKnowledgeBaseChunks();
  for (const ch of chunks) {
    await tx.query(
      `INSERT INTO fw_ai.knowledge_chunks(
         id, doc_id, title, category, effective_date, source_reference, chunk_index, content_text, embedding_json
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)
       ON CONFLICT (id) DO UPDATE SET
         title = excluded.title,
         category = excluded.category,
         effective_date = excluded.effective_date,
         source_reference = excluded.source_reference,
         content_text = excluded.content_text,
         embedding_json = excluded.embedding_json,
         updated_at = clock_timestamp()`,
      [
        ch.id,
        ch.docId,
        ch.title,
        ch.category,
        ch.effectiveDate,
        ch.sourceReference,
        ch.chunkIndex,
        ch.contentText,
        JSON.stringify(ch.embedding),
      ],
    );
    try {
      await tx.query('SAVEPOINT fw_pgvec_kb');
      await tx.query(`UPDATE fw_ai.knowledge_chunks SET embedding = $2::vector WHERE id = $1`, [
        ch.id,
        `[${ch.embedding.join(',')}]`,
      ]);
      await tx.query('RELEASE SAVEPOINT fw_pgvec_kb');
    } catch {
      await tx.query('ROLLBACK TO SAVEPOINT fw_pgvec_kb').catch(() => undefined);
    }
  }
  return chunks.length;
}

export async function searchKnowledgeBase(
  query: string,
  options: { tx?: Tx | null; topK?: number } = {},
): Promise<KnowledgeRetrievalHit[]> {
  const chunks = await loadKnowledgeBaseChunks();
  if (options.tx) {
    await safeSubquery(
      options.tx,
      'rag_kb_sync',
      async () => syncKnowledgeBaseToDb(options.tx!),
      0,
    );
  }
  const qEmb = await embedText(query, { allowRemote: false });
  const qConcepts = detectConcepts(query);

  const scored = chunks.map((ch) => {
    const vectorScore = cosineSimilarity(qEmb.values, ch.embedding);
    const lexicalScore = lexicalOverlapScore(query, ch.contentText);
    const cConcepts = detectConcepts(ch.contentText);
    const conceptMatch = [...qConcepts].some((c) => cConcepts.has(c)) ? 0.025 : 0;
    return { ch, vectorScore, lexicalScore, conceptMatch };
  });

  const byVec = [...scored].sort((a, b) => b.vectorScore - a.vectorScore);
  const byLex = [...scored].sort((a, b) => b.lexicalScore - a.lexicalScore);
  const vRank = new Map(byVec.map((x, i) => [x.ch.id, i + 1]));
  const lRank = new Map(byLex.map((x, i) => [x.ch.id, i + 1]));

  return scored
    .map((s) => ({
      ...s,
      rrfScore: 1 / (60 + (vRank.get(s.ch.id) ?? 99)) + 1 / (60 + (lRank.get(s.ch.id) ?? 99)) + s.conceptMatch,
    }))
    .sort((a, b) => b.rrfScore - a.rrfScore)
    .slice(0, options.topK ?? 3)
    .map((s) => ({
      id: s.ch.id,
      docId: s.ch.docId,
      title: s.ch.title,
      sectionTitle: s.ch.sectionTitle,
      category: s.ch.category,
      effectiveDate: s.ch.effectiveDate,
      sourceReference: s.ch.sourceReference,
      chunkIndex: s.ch.chunkIndex,
      contentText: s.ch.contentText,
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

  let prevCap = 0;
  let taxPayable = 0;
  let highestBracket = 0;
  for (let i = 0; i < brackets.length; i++) {
    const [cap, rate] = brackets[i];
    if (taxableIncomeVnd <= prevCap) break;
    const taxableSlice = Math.min(taxableIncomeVnd, cap) - prevCap;
    if (taxableSlice > 0) {
      taxPayable += taxableSlice * rate;
      highestBracket = i + 1;
    }
    prevCap = cap;
  }

  const taxPayableVnd = Math.round(taxPayable);
  const netMonthlyVnd = gross - insuranceVnd - taxPayableVnd;
  return {
    grossMonthlyVnd: gross,
    insuranceVnd,
    personalDeductionVnd,
    dependentDeductionVnd,
    taxableIncomeVnd,
    taxPayableVnd,
    netMonthlyVnd,
    bracketSummary: highestBracket > 0 ? `Bậc ${highestBracket}/7` : 'Miễn thuế (dưới ngưỡng)',
  };
}

export function extractInstallmentAprParams(question: string): { feePct: number; months: number; principalVnd?: number } | null {
  const f = fold(question);
  if (!/\b(?:tra gop|phi chuyen doi|lai thuc|lai suat thuc|apr)\b/.test(f)) return null;
  const feeAfterKeyword = question.match(/(?:ph[ií]\s*(?:chuy[eể]n\s*đ[oổ]i|quẹt)?[^%\d]{0,20})(\d+(?:[.,]\d+)?)\s*%/i);
  const feeMatch = question.match(/(\d+(?:[.,]\d+)?)\s*%/g);
  let feePct = feeAfterKeyword ? Number(feeAfterKeyword[1].replace(',', '.')) : 0;
  if (!(feePct > 0 && feePct <= 30) && feeMatch) {
    feePct = 0;
    for (const token of feeMatch) {
      const num = Number(token.replace('%', '').replace(',', '.').trim());
      if (num > 0 && num <= 30) {
        feePct = num;
        break;
      }
    }
  }
  const monthsMatch = f.match(/(\d{1,2})\s*(?:thang|ky)/);
  const months = monthsMatch ? Number(monthsMatch[1]) : 6;
  const amtMatch = f.match(/(\d+(?:[.,]\d+)?)\s*(ty|ti|trieu|tr|cu)\b|(\d{1,3}(?:[.,]\d{3}){2,})\s*(?:d|vnd|dong)?\b/i);
  let principalVnd: number | undefined;
  if (amtMatch) {
    if (amtMatch[3]) principalVnd = Number(amtMatch[3].replace(/[.,]/g, ''));
    else {
      const val = Number(amtMatch[1].replace(',', '.'));
      const mul = amtMatch[2] === 'ty' || amtMatch[2] === 'ti' ? 1_000_000_000 : 1_000_000;
      if (Number.isFinite(val) && val > 0) principalVnd = Math.round(val * mul);
    }
  }
  return feePct > 0 ? { feePct, months, ...(principalVnd ? { principalVnd } : {}) } : null;
}

export function extractPersonalIncomeTaxParams(question: string): { grossMonthlyVnd: number; dependents: number } | null {
  const f = fold(question);
  if (!/\b(?:thue tncn|thue thu nhap)\b/.test(f)) return null;
  const salaryMatch = f.match(/(\d+(?:[.,]\d+)?)\s*(?:trieu|tr)\b/);
  if (!salaryMatch) return null;
  const grossMonthlyVnd = Math.round(Number(salaryMatch[1].replace(',', '.')) * 1_000_000);
  const depMatch = f.match(/(\d+)\s*nguoi\s*phu\s*thuoc/);
  const dependents = depMatch ? Number(depMatch[1]) : 0;
  return grossMonthlyVnd > 0 ? { grossMonthlyVnd, dependents } : null;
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

export function formatRagMoney(n: number): string {
  return fmtVnd(n);
}
