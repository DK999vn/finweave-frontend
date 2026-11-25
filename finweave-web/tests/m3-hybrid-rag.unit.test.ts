import { describe, expect, it } from 'vitest';
import { fixture } from '../src/domain/fixtures';
import {
  computeEffectiveInstallmentApr,
  computeVnPersonalIncomeTax,
  hybridRetrieveStoreMemory,
  indexStoreMemory,
} from '../src/domain/ai-rag';
import { askAiAgent } from '../src/services/ai-agent';

describe('Sprint M3 3-Way Hybrid RAG, Knowledge Base & Zero PII', () => {
  it('retrieves F-MOMO-DEMO refreshment beverages with 0 VND parent-child double count', () => {
    const store = fixture('F-MOMO-DEMO');
    const res = hybridRetrieveStoreMemory(
      store,
      'Dạo này mình hay mua đồ uống giải khát gì nhất và tốn bao nhiêu?',
    );
    const labels = res.hits.map((h) => h.label);
    expect(labels.some((l) => l.includes('Trà thái'))).toBe(true);
    expect(labels.some((l) => l.includes('Nước dừa'))).toBe(true);
    expect(labels.some((l) => l.includes('Highlands Coffee'))).toBe(true);
    expect(labels.some((l) => l.includes('Bánh quy'))).toBe(false);
    expect(labels.some((l) => l.includes('Siêu thị FujiMart (VnPay)'))).toBe(false);

    // Exact sum: Lavie 22,000 + Vietcoco 14,500 + Tra thai 18,000 + Tra bi dao 16,000 + HL 110,000 + PL 120,000 + HL 145,000 + Katinat 165,000 = 610,500
    expect(res.aggregation.totalAmountVnd).toBe(610_500);
  });

  it('askAiAgent dispatches Knowledge RAG for APR 5%/6m & VN PIT 30M + 1 dependent', async () => {
    const store = fixture('F-MOMO-DEMO');
    expect(computeEffectiveInstallmentApr(5, 6).effectiveAprPct).toBe(17.14);
    expect(computeVnPersonalIncomeTax(30_000_000, 1).taxPayableVnd).toBe(967_500);

    const aprRes = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: null,
      actorId: 'u1',
      store,
      question: 'Trả góp 0% nhưng thu phí chuyển đổi 5% trong 6 tháng thì lãi thực là bao nhiêu?',
      clockIso: store.clock,
    });
    expect(aprRes.mode).toBe('rag_knowledge');
    expect(aprRes.citations?.some((c) => c.sourceType === 'knowledge_base' && c.docId === 'installment-apr-trap')).toBe(true);
    expect(aprRes.narrative).toContain('17,14%');

    const taxRes = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: null,
      actorId: 'u1',
      store,
      question: 'Thuế TNCN khi lương 30 triệu với 1 người phụ thuộc?',
      clockIso: store.clock,
    });
    expect(taxRes.mode).toBe('rag_knowledge');
    expect(taxRes.citations?.some((c) => c.sourceType === 'knowledge_base' && c.docId === 'vn-personal-income-tax')).toBe(true);
    expect(taxRes.narrative).toContain('967.500');
  });

  it('strips raw phone, email & bank account numbers before indexing store memory', () => {
    const store = fixture('F-MOMO-DEMO');
    store.events.push({
      id: 'EV-PII',
      kind: 'expense',
      amount: '50000',
      account: 'wallet',
      category: 'Khác',
      description: 'Test 0987654321 mail@domain.vn STK 998877665544',
      date: '2026-11-24',
      posting: 'posted',
      reconciliation: 'clear',
      source: 'test',
      reference: 'PII-1',
      version: 1,
      history: [],
    });
    const indexed = indexStoreMemory(store);
    const joined = indexed.chunks.map((c) => c.contentText).join('\n');
    expect(indexed.redactedPiiCount).toBeGreaterThanOrEqual(3);
    expect(joined).not.toContain('0987654321');
    expect(joined).not.toContain('mail@domain.vn');
    expect(joined).not.toContain('998877665544');
  });
});
