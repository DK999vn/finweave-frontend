import assert from 'node:assert/strict';
import test from 'node:test';
import { DATA_PROCESSORS_REGISTRY } from '../src/runtime/data-processors.ts';
import { Identity } from '../src/runtime/identity.ts';
import { contract } from '../src/runtime/contracts.ts';
import { computeProactiveBriefing } from '../src/runtime/ai-briefing.ts';

test('Handoff fixes: data-processors excludes legacy groq/azure entries', () => {
  assert.equal(DATA_PROCESSORS_REGISTRY.some((p) => p.id === 'groq_whisper' || p.id === 'microsoft_azure_tts'), false);
  assert.ok(DATA_PROCESSORS_REGISTRY.length >= 6);
});

test('Handoff fixes: business-contract allows optional context on previewMutationInput variants', () => {
  const variants = contract.components.schemas.previewMutationInput.oneOf;
  assert.ok(variants.length > 0);
  for (const v of variants) {
    assert.ok(v.properties.context, 'context property should exist on previewMutation variant');
    assert.equal(v.required.includes('context'), false, 'context must remain optional');
  }
});

test('Handoff fixes: Identity.resendChallenge validates malformed/missing challengeId', async () => {
  const id = new Identity({ pepper: 'test-pepper' } as any, 'dummy');
  const fakeTx: any = { one: async () => null };
  const errMissing = await id.resendChallenge(fakeTx, '');
  assert.equal((errMissing as any).code, 'CHALLENGE_INVALID');
  const errUnknown = await id.resendChallenge(fakeTx, 'nonexistent-challenge');
  assert.equal((errUnknown as any).code, 'CHALLENGE_INVALID');
});

test('Handoff fixes: backend briefing does not emit Safe-to-Spend English label in prompts', () => {
  const b = computeProactiveBriefing(
    {
      accounts: [{ id: 'bank', payload: { kind: 'bank', opening: { value: '20000000' }, archived: false } }],
      events: [
        { id: 'e1', payload: { kind: 'expense', accountId: 'bank', amount: { value: '500000' }, date: '2026-09-29', category: 'Hóa đơn', description: 'EVN', posting: 'posted' } },
        { id: 'e2', payload: { kind: 'expense', accountId: 'bank', amount: { value: '500000' }, date: '2026-10-29', category: 'Hóa đơn', description: 'EVN', posting: 'posted' } },
      ],
      budgets: [],
      goals: [],
      plans: [],
    },
    '2026-11-25T10:00:00+07:00',
  );
  assert.equal(b.suggestedPrompts.some((p) => p.includes('Safe-to-Spend')), false);
});
