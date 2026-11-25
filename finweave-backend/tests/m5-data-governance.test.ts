import assert from 'node:assert/strict';
import test from 'node:test';
import {
  executeRightToBeForgotten,
  exportWorkspaceDataBundle,
  getGovernanceOverview,
  updateAiPermissionTier,
  updateDataConsents,
} from '../src/runtime/data-governance.ts';

function sampleM5Facts() {
  return {
    workspaceId: 'WS-M5',
    clock: '2026-11-25T18:00:00+07:00',
    accounts: [
      { id: 'bank', payload: { name: 'TPBank Chính', kind: 'bank', openingBalance: { value: '42000000', currency: 'VND' }, archived: false } },
      { id: 'wallet', payload: { name: 'Ví MoMo', kind: 'wallet', openingBalance: { value: '4500000', currency: 'VND' }, archived: false } },
    ],
    events: [
      { id: 'inc1', payload: { kind: 'income', accountId: 'bank', amount: { value: '32000000', currency: 'VND' }, date: '2026-11-05', category: 'Thu nhập', description: 'Lương tháng 11', posting: 'posted', source: 'S-BANK' } },
      { id: 'grab1', payload: { kind: 'expense', accountId: 'wallet', amount: { value: '95000', currency: 'VND' }, date: '2026-11-22', category: 'Chưa phân loại', description: 'GRAB*A-123 Chuyen xe som', posting: 'posted', source: 'Ví MoMo' } },
    ],
    goals: [{ id: 'G1', payload: { name: 'Mua nhà 2 tỷ', status: 'active', target: '2000000000', due: '2031-11-01' } }],
    plans: [],
  };
}

test('GATE M5 Governance: 4 pillars overview, Decree 13 consents, AI permission revoke, export & Right to be Forgotten', async () => {
  const facts = sampleM5Facts();
  const ov = await getGovernanceOverview(null, 'WS-M5', facts, '2026-11');

  assert.equal(ov.securityAndPrivacy.rowLevelSecurity, true);
  assert.equal(ov.securityAndPrivacy.decree13Compliance, true);
  assert.equal(ov.lineageAndAudit.totalEvents, 2);
  assert(ov.dataQuality.hygiene.issues.some((i) => i.eventId === 'grab1' && i.type === 'uncategorized'));
  assert(ov.dataQuality.merchantAliases.length > 0);

  // Update Decree 13 consent scopes
  const cRes = await updateDataConsents(null, 'WS-M5', 'u1', ['transaction_analysis', 'ocr_receipts']);
  assert.deepEqual(cRes.consents, ['transaction_analysis', 'ocr_receipts']);

  // Grant auto_envelope then 1-tap revoke -> Read-Only & pauses Agent Wallet
  const granted = await updateAiPermissionTier(null, 'WS-M5', 'u1', { tier: 'auto_envelope', expiresInDays: 14 });
  assert.equal(granted.aiPermissionTier, 'auto_envelope');
  assert.equal(granted.walletPaused, false);

  const revoked = await updateAiPermissionTier(null, 'WS-M5', 'u1', { revoke: true });
  assert.equal(revoked.aiPermissionTier, 'read_only');
  assert.equal(revoked.walletPaused, true);

  // Export JSON + RFC-4180 CSV
  const exported = await exportWorkspaceDataBundle(null, 'WS-M5', facts);
  assert.equal((exported.jsonBundle.events as any[]).length, 2);
  assert(exported.csvTransactions.includes('id,date,kind,amount_vnd,category,account,source,description'));
  assert(exported.csvTransactions.includes('GRAB*A-123 Chuyen xe som'));

  // Right to be Forgotten purges consents & pauses wallet
  const forgotten = await executeRightToBeForgotten(null, 'WS-M5', 'u1');
  assert.equal(forgotten.forgotten, true);
  assert.equal(forgotten.aiPermissionTier, 'read_only');
  assert.equal(forgotten.walletPaused, true);

  const afterOv = await getGovernanceOverview(null, 'WS-M5', facts, '2026-11');
  assert.equal(afterOv.securityAndPrivacy.consents.length, 0);
  assert.equal(afterOv.userControl.agentWallet.paused, true);
  assert(afterOv.lineageAndAudit.auditTrail.some((a) => a.actionType === 'right_to_be_forgotten'));
});
