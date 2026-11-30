// P1-13: Kiem ngan sach bang thong Neon Free (5 GB/thang) va nhip dump theo co DB (nfr-operations §9.2).

export const MIB = 1024 * 1024;
export const GIB = 1024 * 1024 * 1024;
export const NEON_FREE_EGRESS_BYTES = 5 * GIB;

/**
 * Evaluate whether backup should run according to DB size and monthly Neon egress budget.
 * @param {{ dbSizeBytes: number; monthlyEgressBytes: number; now?: Date; force?: boolean }} input
 */
export function evaluateBackupBudget(input) {
  const { dbSizeBytes, monthlyEgressBytes, now = new Date(), force = false } = input;
  if (!Number.isFinite(dbSizeBytes) || dbSizeBytes < 0) {
    throw new Error('INVALID_DB_SIZE_BYTES');
  }
  if (!Number.isFinite(monthlyEgressBytes) || monthlyEgressBytes < 0) {
    throw new Error('INVALID_MONTHLY_EGRESS_BYTES');
  }

  const usedRatio = monthlyEgressBytes / NEON_FREE_EGRESS_BYTES;
  const projectedBytes = monthlyEgressBytes + dbSizeBytes;
  const projectedRatio = projectedBytes / NEON_FREE_EGRESS_BYTES;

  let cadence = 'nightly';
  if (dbSizeBytes > 100 * MIB) {
    cadence = 'upgrade-required';
  } else if (dbSizeBytes >= 50 * MIB) {
    cadence = 'every-2-days';
  }

  const warnings = [];
  if (usedRatio >= 0.7 || projectedRatio >= 0.7) {
    warnings.push({
      severity: 'P2',
      code: 'EGRESS_BUDGET_70_PERCENT',
      message: `Neon monthly egress is at ${(usedRatio * 100).toFixed(1)}% (projected ${(projectedRatio * 100).toFixed(1)}%).`,
    });
  }

  if (cadence === 'upgrade-required') {
    return {
      shouldRun: false,
      cadence,
      reason: 'DB_SIZE_EXCEEDS_100_MIB_UPGRADE_REQUIRED',
      usedRatio,
      projectedRatio,
      alert: {
        severity: 'P2',
        code: 'DB_SIZE_UPGRADE_REQUIRED',
        message: 'Database exceeds 100 MiB; upgrade Neon to Launch (500 GB egress) before resuming nightly dumps.',
      },
      warnings,
    };
  }

  if (projectedRatio > 0.9) {
    return {
      shouldRun: false,
      cadence,
      reason: 'EGRESS_BUDGET_EXCEEDED',
      usedRatio,
      projectedRatio,
      alert: {
        severity: 'P1',
        code: 'EGRESS_BUDGET_EXCEEDED',
        message: `Projected Neon egress (${(projectedRatio * 100).toFixed(1)}%) exceeds 90% hard threshold of 5 GiB free quota.`,
      },
      warnings,
    };
  }

  if (cadence === 'every-2-days' && !force) {
    const vnDate = new Date(now.getTime() + 7 * 60 * 60 * 1000);
    const dayOfMonth = vnDate.getUTCDate();
    if (dayOfMonth % 2 !== 0) {
      return {
        shouldRun: false,
        cadence,
        reason: 'CADENCE_SKIP_ODD_DAY',
        usedRatio,
        projectedRatio,
        alert: null,
        warnings,
      };
    }
  }

  return {
    shouldRun: true,
    cadence,
    reason: 'OK',
    usedRatio,
    projectedRatio,
    alert: null,
    warnings,
  };
}
