import { describe, expect, it } from 'vitest';
import { fixture } from '../src/domain/fixtures';
import {
  addLearnedMerchantAlias,
  appendLocalAuditEntry,
  buildGovernanceExportJson,
  buildTransactionsCsv,
  computeDataLineage,
  executeLocalRightToBeForgotten,
  loadGovernanceState,
  markLocalAuditUndone,
  revokeAiPermissionNow,
  saveConsentPurposes,
  scanStoreQuality,
  setAiPermissionTier,
} from '../src/domain/data-governance';

describe('Sprint M5 4-Pillar Data Governance Center', () => {
  it('scans F-MOMO-DEMO hygiene, computes lineage & manages learned merchant aliases', () => {
    const store = fixture('F-MOMO-DEMO');
    const lineage = computeDataLineage(store);
    expect(lineage.totalEvents).toBeGreaterThan(10);
    expect(lineage.bySource.some((s) => s.source === 'S-BANK')).toBe(true);

    const scan = scanStoreQuality(store, []);
    expect(scan.issues.some((i) => i.eventId === 'MM-GRAB-01')).toBe(true);

    const updated = addLearnedMerchantAlias('GRAB*A-123', 'Grab', 'Đi lại');
    expect(updated.learnedAliases[0].canonicalName).toBe('Grab');
  });

  it('enforces Decree 13 consents, AI permission revoke, Undo trail, Export & Right to be Forgotten', () => {
    const store = fixture('F-MOMO-DEMO');
    const c = saveConsentPurposes(['transaction_analysis']);
    expect(c.consents).toEqual(['transaction_analysis']);

    const granted = setAiPermissionTier('auto_envelope', 30);
    expect(granted.state.aiPermissionTier).toBe('auto_envelope');
    expect(granted.wallet.paused).toBe(false);

    const revoked = revokeAiPermissionNow();
    expect(revoked.state.aiPermissionTier).toBe('read_only');
    expect(revoked.wallet.paused).toBe(true);

    const withAudit = appendLocalAuditEntry({
      actionType: 'hygiene_cleanup',
      summary: 'Dọn sạch MM-GRAB-01',
      undoEvents: [{ eventId: 'MM-GRAB-01', previousCategory: 'Chưa phân loại' }],
    });
    const undone = markLocalAuditUndone(withAudit.auditTrail[0].id);
    expect(undone.auditTrail[0].undoneAt).toBeTruthy();

    const jsonStr = buildGovernanceExportJson(store, loadGovernanceState());
    const parsed = JSON.parse(jsonStr);
    expect(parsed.events.length).toBe(store.events.length);

    const csvStr = buildTransactionsCsv(store);
    expect(csvStr).toContain('id,date,kind,amount_vnd,category,account,source,description');
    expect(csvStr).toContain('MM-GRAB-01');

    const forgotten = executeLocalRightToBeForgotten();
    expect(forgotten.state.consents).toHaveLength(0);
    expect(forgotten.state.aiPermissionTier).toBe('read_only');
    expect(forgotten.wallet.paused).toBe(true);
  });
});
