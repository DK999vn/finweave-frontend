import { describe, expect, it } from 'vitest';
import { fixture } from '../src/domain/fixtures';
import { computeStoreForecastRadar } from '../src/domain/ai-forecasting';
import {
  buildVietQrEmvCoPayload,
  createLocalPaymentIntent,
  DEFAULT_AGENT_WALLET,
  settleLocalPaymentIntent,
} from '../src/domain/agent-wallet';
import { askAiAgent } from '../src/services/ai-agent';

describe('Sprint M4 7 Forecasting Models & 5-Layer Agent Spend Envelope', () => {
  it('computes all 7 proactive forecasting models accurately on F-MOMO-DEMO', () => {
    const store = fixture('F-MOMO-DEMO');
    const radar = computeStoreForecastRadar(store);

    expect(radar.cashflowForecast.points.length).toBeGreaterThanOrEqual(4);
    expect(radar.cashflowForecast.safeToSpendVnd).toBeGreaterThan(0);
    expect(radar.runway.runwayDays).toBeGreaterThan(0);
    expect(radar.recurringBills.upcoming30d.some((b) => b.merchant === 'EVN Điện lực')).toBe(true);
    expect(radar.recurringBills.priceCreepAlerts.some((c) => c.merchant === 'VNPT Internet' && c.increasePct > 10)).toBe(true);
    expect(radar.repurchaseAlerts.some((r) => r.itemName.includes('Nước khoáng'))).toBe(true);
    expect(radar.seasonalAlerts.some((s) => s.eventName.includes('12/12'))).toBe(true);
    expect(radar.wishlistSignals.some((w) => w.verdict === 'overpriced_wait')).toBe(true);
    expect(radar.goalForecasts).toHaveLength(1);
  });

  it('enforces 5-layer wallet security, VietQR payload & anti-replay settlement', () => {
    const blocked = createLocalPaymentIntent({
      wallet: { ...DEFAULT_AGENT_WALLET },
      merchantCanonical: 'Nguyen Van B P2P',
      amountVnd: 300_000,
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.blockCode).toBe('P2P_TRANSFER_BLOCKED');

    const ok = createLocalPaymentIntent({
      wallet: { ...DEFAULT_AGENT_WALLET },
      merchantCanonical: 'EVN Điện lực',
      amountVnd: 865_000,
      nowMs: 1_700_000_000_000,
    });
    expect(ok.allowed).toBe(true);
    expect(ok.intent!.requiresPasskey).toBe(true);
    expect(ok.intent!.vietQrPayload).toBe(
      buildVietQrEmvCoPayload({ amountVnd: 865_000, memo: ok.intent!.billCode }),
    );

    const noPasskey = settleLocalPaymentIntent({
      intentToken: ok.intent!.intentToken,
      passkeyVerified: false,
      nowMs: 1_700_000_020_000,
    });
    expect(noPasskey.settled).toBe(false);
    expect(noPasskey.code).toBe('PASSKEY_REQUIRED');

    const settled = settleLocalPaymentIntent({
      intentToken: ok.intent!.intentToken,
      passkeyVerified: true,
      nowMs: 1_700_000_030_000,
      wallet: { ...DEFAULT_AGENT_WALLET },
    });
    expect(settled.settled).toBe(true);

    const replay = settleLocalPaymentIntent({
      intentToken: ok.intent!.intentToken,
      passkeyVerified: true,
      nowMs: 1_700_000_040_000,
    });
    expect(replay.settled).toBe(false);
    expect(replay.code).toBe('TOKEN_ALREADY_USED');
  });

  it('askAiAgent dispatches forecast_radar and payment_intent cleanly', async () => {
    const store = fixture('F-MOMO-DEMO');
    const r1 = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: null,
      actorId: 'u1',
      store,
      question: 'Dự báo dòng tiền, ngày cháy túi và nhắc mua lại đồ tiêu dùng',
      clockIso: store.clock,
    });
    expect(r1.mode).toBe('forecast_radar');
    expect(r1.forecastRadar).toBeDefined();

    const r2 = await askAiAgent({
      mode: 'synthetic_mock',
      workspaceId: null,
      actorId: 'u1',
      store,
      question: 'Thanh toán hóa đơn điện EVN sắp đến hạn bằng Ví Ủy Quyền AI',
      clockIso: store.clock,
    });
    expect(r2.mode).toBe('payment_intent');
    expect(r2.paymentIntent?.allowed).toBe(true);
  });
});
