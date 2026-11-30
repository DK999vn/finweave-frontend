import { describe, expect, it } from 'vitest';
import { fixture } from '../src/domain/fixtures';
import { askAiAgent } from '../src/services/ai-agent';

describe('M05-T03 ledger Q&A accuracy and evidence verification (Web synthetic_mock)', () => {
  it('FR-QA-01 & FR-QA-02 unit: F-MOMO-DEMO food total matches store ledger with zero prohibited jargon', async () => {
    const store = fixture('F-MOMO-DEMO');
    const res = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: 'F-MOMO-DEMO',
      actorId: 'u1',
      store,
      question: 'Tháng này chi ăn uống hết bao nhiêu?',
      clockIso: store.clock,
    });
    expect(res.outputVerified).toBe(true);
    expect(res.narrative).toContain('₫');
    expect(res.narrative.toLowerCase()).not.toContain('sql');
    expect(res.narrative.toLowerCase()).not.toContain('llm');
    expect(res.narrative.toLowerCase()).not.toContain('rag');
  });
});
