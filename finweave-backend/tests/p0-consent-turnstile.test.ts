// P0 (01/12/2026): đồng ý mặc định là chưa đồng ý (CON-L02), xác nhận 18+ được giữ khi đổi lựa chọn (CON-V03),
// Turnstile kiểm ở server (FR-AUTH-14), thanh toán thay người dùng nằm ngoài phạm vi (CON-L17).
import assert from 'node:assert/strict';
import test from 'node:test';
import { hasConsentPurpose, updateDataConsents, type ConsentPurpose } from '../src/runtime/data-governance.ts';
import { requireTurnstile } from '../src/runtime/turnstile.ts';
import { outOfScopePaymentBlock } from '../src/runtime/agent-wallet.ts';
import { AGENT_PAYMENTS_ENABLED } from '../src/runtime/product-scope.ts';

test('CON-L02: workspace without any consent record has no consent', async () => {
  assert.equal(await hasConsentPurpose(null, 'WS-P0-NONE', 'transaction_analysis'), false);
  assert.equal(await hasConsentPurpose(null, 'WS-P0-NONE', 'ocr_receipts'), false);
});

test('CON-V03: age attestation survives later consent changes; unknown purposes are dropped', async () => {
  await updateDataConsents(null, 'WS-P0-AGE', 'u1', ['age_18_plus', 'transaction_analysis']);
  const next = await updateDataConsents(null, 'WS-P0-AGE', 'u1', ['ocr_receipts', 'bogus' as ConsentPurpose]);
  assert.deepEqual([...next.consents].sort(), ['age_18_plus', 'ocr_receipts']);
  assert.equal(await hasConsentPurpose(null, 'WS-P0-AGE', 'transaction_analysis'), false);
});

test('FR-AUTH-14: Turnstile is skipped without a secret, enforced with one', async () => {
  await requireTurnstile({}, { secret: '' });
  await assert.rejects(requireTurnstile({}, { secret: 's' }), (e: any) => e.code === 'FORBIDDEN' && e.status === 403);
  const pass = (async () => new Response(JSON.stringify({ success: true }), { status: 200 })) as typeof fetch;
  const deny = (async () => new Response(JSON.stringify({ success: false }), { status: 200 })) as typeof fetch;
  const down = (async () => { throw new Error('offline'); }) as typeof fetch;
  await requireTurnstile({ 'x-fw-turnstile': 'tok' }, { secret: 's', fetcher: pass });
  await assert.rejects(requireTurnstile({ 'x-fw-turnstile': 'tok' }, { secret: 's', fetcher: deny }), (e: any) => e.code === 'FORBIDDEN');
  await assert.rejects(requireTurnstile({ 'x-fw-turnstile': 'tok' }, { secret: 's', fetcher: down }), (e: any) => e.code === 'UPSTREAM_UNAVAILABLE');
});

test('CON-L17: agent payments are out of scope for the contest build', () => {
  assert.equal(AGENT_PAYMENTS_ENABLED, false);
  const block = outOfScopePaymentBlock();
  assert.equal(block.allowed, false);
  assert.equal(block.blockCode, 'PAYMENTS_OUT_OF_SCOPE');
});
