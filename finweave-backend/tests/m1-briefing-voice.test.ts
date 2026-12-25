import assert from 'node:assert/strict';
import test from 'node:test';
import { computeProactiveBriefing } from '../src/runtime/ai-briefing.ts';
import { normalizeVietnameseMoneySpeech, transcribeAudioWithGemini } from '../src/runtime/ai-voice.ts';

function sampleBriefingFacts() {
  return {
    accounts: [
      { id: 'bank', payload: { name: 'TPBank Chính', kind: 'bank', openingBalance: { value: '42000000', currency: 'VND' }, archived: false } },
      { id: 'wallet', payload: { name: 'Ví MoMo', kind: 'wallet', openingBalance: { value: '4500000', currency: 'VND' }, archived: false } },
    ],
    events: [
      { id: 'inc1', payload: { kind: 'income', accountId: 'bank', amount: { value: '32000000', currency: 'VND' }, date: '2026-11-05', category: 'Thu nhập', description: 'Lương tháng 11', posting: 'posted' } },
      { id: 'vnpt9', payload: { kind: 'expense', accountId: 'bank', amount: { value: '220000', currency: 'VND' }, date: '2026-09-23', category: 'Hóa đơn', description: 'VNPT Internet tháng 9', posting: 'posted' } },
      { id: 'vnpt10', payload: { kind: 'expense', accountId: 'bank', amount: { value: '220000', currency: 'VND' }, date: '2026-10-23', category: 'Hóa đơn', description: 'VNPT Internet tháng 10', posting: 'posted' } },
      { id: 'vnpt11', payload: { kind: 'expense', accountId: 'bank', amount: { value: '265000', currency: 'VND' }, date: '2026-11-23', category: 'Hóa đơn', description: 'VNPT Internet tháng 11', posting: 'posted' } },
      { id: 'evn9', payload: { kind: 'expense', accountId: 'bank', amount: { value: '850000', currency: 'VND' }, date: '2026-09-29', category: 'Hóa đơn', description: 'EVN Điện lực tháng 9', posting: 'posted' } },
      { id: 'evn10', payload: { kind: 'expense', accountId: 'bank', amount: { value: '880000', currency: 'VND' }, date: '2026-10-29', category: 'Hóa đơn', description: 'EVN Điện lực tháng 10', posting: 'posted' } },
      { id: 'w_old', payload: { kind: 'expense', accountId: 'wallet', amount: { value: '400000', currency: 'VND' }, date: '2026-11-08', category: 'Ăn uống', description: 'Ăn uống tuần 1', posting: 'posted' } },
      { id: 'w_cur', payload: { kind: 'expense', accountId: 'wallet', amount: { value: '320000', currency: 'VND' }, date: '2026-11-24', category: 'Ăn uống', description: 'Ăn tối gia đình', posting: 'posted' } },
    ],
    budgets: [
      { id: 'B_11', payload: { month: '2026-11', accountIds: ['bank', 'wallet'], income: '32000000', reserve: '10000000', categories: [{ category: 'Ăn uống', amount: '3000000' }] } },
    ],
    goals: [
      { id: 'G1', payload: { name: 'Mua nhà 2 tỷ', status: 'active', target: '2000000000', due: '2031-11-01', contributionSchedule: { amount: '10000000', account: 'bank', start: '2026-12-05', day: 5 } } },
    ],
    plans: [],
  };
}

test('M1 Unit: computeProactiveBriefing calculates Safe-to-Spend, Runway, Price Creep & Weekly Recap', () => {
  const b = computeProactiveBriefing(sampleBriefingFacts(), '2026-11-25T18:00:00+07:00');
  // Available cash: 42M + 4.5M + 32M - (220k + 220k + 265k + 850k + 880k + 400k + 320k = 3,155,000) = 75,345,000
  assert.equal(b.availableCashVnd, 75_345_000);
  // Upcoming bill in 7d: EVN (last 2026-10-29 + 30d = 2026-11-28, median [850k, 880k] = 865k)
  assert.equal(b.upcomingBills7d.length, 1);
  assert.equal(b.upcomingBills7d[0].merchant, 'EVN Điện lực');
  assert.equal(b.upcomingBills7d[0].expectedAmountVnd, 865_000);
  assert.equal(b.upcomingBills7dTotalVnd, 865_000);

  // Price creep detected on VNPT (220k -> 265k = +20.5%)
  assert.equal(b.priceCreepAlerts.length, 1);
  assert.equal(b.priceCreepAlerts[0].merchant, 'VNPT Internet');
  assert(b.priceCreepAlerts[0].increasePct >= 20);

  // G17, ADR-0021: Tiêu được = B − O − S − G trong kỳ tới ngày nhận tiền (không lương: 30 ngày cuốn chiếu),
  // không trừ quỹ dự phòng 3 tháng (đó là một mục tiêu nằm trong G). S = 0, G = 10.000.000.
  // behavior.md §5: hóa đơn máy tự đoán chỉ là gợi ý, chưa vào O cho tới khi người dùng xác nhận thành khoản định kỳ (B30, 25/12/2026).
  assert.equal(b.emergencyReserveVnd, 0);
  assert.equal(b.safeToSpendVnd, 75_345_000 - 10_000_000);
  assert.equal(b.afterBillsVnd, 75_345_000);
  assert(b.weightedDailyBurnVnd > 0);
  assert.equal(b.runwayDays, Math.floor(b.availableCashVnd / b.weightedDailyBurnVnd));
  assert.equal(b.weeklyRecap.thisWeekExpenseVnd, 265_000 + 320_000);
  assert.match(b.weeklyRecap.summaryText, /585\.000/);
});

test('M1 Unit: normalizeVietnameseMoneySpeech & transcribeAudioWithGemini dual-path voice', async () => {
  assert.equal(normalizeVietnameseMoneySpeech('Chi hai triệu rưỡi mua tai nghe'), 'Chi 2.500.000 đ mua tai nghe');
  assert.equal(normalizeVietnameseMoneySpeech('Mua trà sữa 65k hôm nay'), 'Mua trà sữa 65.000 đ hôm nay');
  assert.equal(normalizeVietnameseMoneySpeech('Đặt vé máy bay 4,5 triệu'), 'Đặt vé máy bay 4.500.000 đ');
  assert.equal(normalizeVietnameseMoneySpeech('Chi một trăm năm mươi nghìn ăn tối'), 'Chi 150.000 đ ăn tối');
  assert.equal(normalizeVietnameseMoneySpeech('Mua sách 2 triệu rưỡi'), 'Mua sách 2.500.000 đ');

  const audioB64 = Buffer.alloc(64, 1).toString('base64');
  const prevKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    const noKey = await transcribeAudioWithGemini({ audioBase64: audioB64, mimeType: 'audio/webm;codecs=opus' });
    assert.equal(noKey.available, false);
    assert.equal(noKey.reason, 'SERVER_TRANSCRIBE_NOT_CONFIGURED');

    process.env.GEMINI_API_KEY = 'fake-voice-key';
    const okRes = await transcribeAudioWithGemini({
      audioBase64: audioB64,
      mimeType: 'audio/webm;codecs=opus',
      fetcher: async () =>
        new Response(
          JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Chi hai triệu rưỡi mua tai nghe chống ồn' }] } }] }),
          { status: 200 },
        ),
    });
    assert.equal(okRes.available, true);
    assert.equal(okRes.transcript, 'Chi 2.500.000 đ mua tai nghe chống ồn');

    await assert.rejects(
      () => transcribeAudioWithGemini({ audioBase64: audioB64, mimeType: 'text/plain' }),
      /AUDIO_MIME_UNSUPPORTED/,
    );
  } finally {
    if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = prevKey;
  }
});
