import { describe, expect, it } from 'vitest';
import { computeProactiveBriefing } from '../src/domain/ai-briefing';
import { fixture } from '../src/domain/fixtures';
import { detectVoiceCapability, normalizeVietnameseMoneySpeech } from '../src/services/voice';

describe('Sprint M1 briefing, F-MOMO-DEMO & voice normalization', () => {
  it('computes Safe-to-Spend, EVN 7-day bill, VNPT price creep & Weekly Recap from F-MOMO-DEMO', () => {
    const store = fixture('F-MOMO-DEMO');
    expect(store.accounts).toHaveLength(3);
    expect(store.goals).toHaveLength(1);

    const briefing = computeProactiveBriefing(store, store.clock);
    expect(briefing.availableCashVnd).toBeGreaterThan(100_000_000);
    expect(briefing.safeToSpendVnd).toBeLessThan(briefing.availableCashVnd);
    expect(briefing.monthlyGoalAllocationVnd).toBe(10_000_000);
    expect(briefing.upcomingBills7d.some((b) => b.merchant === 'EVN Điện lực')).toBe(true);
    expect(briefing.priceCreepAlerts.some((a) => a.merchant === 'VNPT Internet' && a.increasePct > 15)).toBe(true);
    expect(briefing.weeklyRecap.thisWeekExpenseVnd).toBeGreaterThan(0);
    expect(briefing.suggestedPrompts.length).toBeGreaterThanOrEqual(2);
  });

  it('normalizes Vietnamese voice currency phrases accurately', () => {
    expect(normalizeVietnameseMoneySpeech('Chi hai triệu rưỡi mua tai nghe')).toBe('Chi 2.500.000 đ mua tai nghe');
    expect(normalizeVietnameseMoneySpeech('Mua cà phê 65k')).toBe('Mua cà phê 65.000 đ');
    expect(normalizeVietnameseMoneySpeech('Chuyển bốn trăm nghìn tiền nhà')).toBe('Chuyển 400.000 đ tiền nhà');
    expect(['speech_recognition', 'media_recorder', 'none']).toContain(detectVoiceCapability());
  });
});
