import { describe, expect, it } from 'vitest';
import { fixture } from '../src/domain/fixtures';
import {
  extractSelfCorrectedText,
  parseVietnameseMoneyVnd,
  tryBuildMockNaturalRecordResponse,
} from '../src/domain/natural-record';

describe('M05-T01 natural language recording parser (Web synthetic_mock)', () => {
  it('FR-REC-01 unit: parses self-corrections and slang to bigint VND without LLM', () => {
    expect(parseVietnameseMoneyVnd('trưa ăn phở hai củ rưỡi… à không, bốn lăm nghìn')).toBe(45_000n);
    expect(extractSelfCorrectedText('trưa ăn phở hai củ rưỡi… à không, bốn lăm nghìn').selfCorrected).toBe(true);
    expect(parseVietnameseMoneyVnd('trả grab trăm mốt')).toBe(110_000n);
    expect(parseVietnameseMoneyVnd('đổ xăng 5 lít')).toBe(500_000n);
    expect(parseVietnameseMoneyVnd('mua quà 2tr5')).toBe(2_500_000n);
  });

  it('FR-REC-02 unit: asks for missing amount with 0 tool proposals', () => {
    const store = fixture('F-MOMO-DEMO');
    const res = tryBuildMockNaturalRecordResponse('trưa ăn phở', store, store.clock);
    expect(res).not.toBeNull();
    expect(res?.toolCalls).toEqual([]);
    expect(res?.narrative).toContain('bao nhiêu');
  });

  it('FR-REC-03 unit: creates non-mutating add_transaction preview card with impact preview', () => {
    const store = fixture('F-MOMO-DEMO');
    const res = tryBuildMockNaturalRecordResponse(
      'trưa ăn phở hai củ rưỡi… à không, bốn lăm nghìn',
      store,
      store.clock,
    );
    expect(res?.toolCalls?.length).toBe(1);
    const p = res!.toolCalls![0]!;
    expect(p.name).toBe('add_transaction');
    expect(p.requiresConfirmation).toBe(true);
    expect(p.args.amountVnd).toBe(45_000);
    expect(p.args.category).toBe('Ăn uống');
    expect(p.impactPreview.some((row) => row.value.includes('45.000'))).toBe(true);
  });
});
