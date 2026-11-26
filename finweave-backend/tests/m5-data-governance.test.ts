import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decryptSensitiveField,
  encryptSensitiveField,
  executeRightToBeForgotten,
  exportWorkspaceDataBundle,
  getGovernanceOverview,
  hasConsentPurpose,
  isReadOnlyAiPermission,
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

test('Patch M5.1 Governance Hardening: 1-month income outlier threshold, read_only & consent gates, AES-256-GCM encryption', async () => {
  // 1-month user with 30M income and valid 12M rent/expense should NOT false-positive >50% monthly income outlier
  const oneMonthFacts = {
    workspaceId: 'WS-M5-1M',
    clock: '2026-11-25',
    events: [
      { id: 'inc1', payload: { kind: 'income', accountId: 'bank', amount: { value: '30000000', currency: 'VND' }, date: '2026-11-05', category: 'Thu nhập', description: 'Lương T11', posting: 'posted' } },
      { id: 'exp1', payload: { kind: 'expense', accountId: 'bank', amount: { value: '12000000', currency: 'VND' }, date: '2026-11-10', category: 'Mua sắm', description: 'Mua bàn làm việc', posting: 'posted' } },
    ],
  };
  const ov = await getGovernanceOverview(null, 'WS-M5-1M', oneMonthFacts, '2026-11');
  assert.equal(ov.dataQuality.hygiene.summaryByType.ocr_outlier, 0);

  // read_only AI permission & consent purpose enforcement helpers
  await updateAiPermissionTier(null, 'WS-M5-1M', 'u1', { tier: 'read_only' });
  assert.equal(await isReadOnlyAiPermission(null, 'WS-M5-1M'), true);
  await updateAiPermissionTier(null, 'WS-M5-1M', 'u1', { tier: 'co_pilot', expiresInDays: 7 });
  assert.equal(await isReadOnlyAiPermission(null, 'WS-M5-1M'), false);

  await updateDataConsents(null, 'WS-M5-1M', 'u1', ['transaction_analysis']);
  assert.equal(await hasConsentPurpose(null, 'WS-M5-1M', 'transaction_analysis'), true);
  assert.equal(await hasConsentPurpose(null, 'WS-M5-1M', 'semantic_memory_rag'), false);

  // AES-256-GCM envelope round-trip + tamper detection
  const secretKey = 'demo-momo-test-key-material-2026';
  const sealed = encryptSensitiveField('036988886868', 'ws:WS-M5-1M', secretKey);
  assert(sealed.startsWith('aes256gcm:'));
  assert(!sealed.includes('036988886868'));
  assert.equal(decryptSensitiveField(sealed, 'ws:WS-M5-1M', secretKey), '036988886868');
  assert.throws(() => decryptSensitiveField(sealed, 'ws:OTHER', secretKey));
});
