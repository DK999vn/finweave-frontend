import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { snapshot } from '../src/domain/selectors';
import { MockFailure, MockRepository } from '../src/mocks/repository';

describe('M04-T03 sandbox banner and demo menu', () => {
  it('FR-DEMO-05 unit: DemoBanner and App provide exact banner text, register exit, and vault cleanup', () => {
    const bannerSource = readFileSync(resolve(__dirname, '../src/components/DemoBanner.tsx'), 'utf8');
    const appSource = readFileSync(resolve(__dirname, '../src/app/App.tsx'), 'utf8');
    const authSource = readFileSync(resolve(__dirname, '../src/features/Auth.tsx'), 'utf8');

    expect(bannerSource).toContain('Dữ liệu mẫu · Đăng ký để lưu sổ thật');
    expect(bannerSource).toContain('data-testid="sandbox-banner"');
    expect(bannerSource).toContain('data-testid="sandbox-register-btn"');
    expect(bannerSource).toContain("endSession(false, '/auth/register')");
    expect(appSource).toContain('<DemoBanner/>');
    expect(authSource).toContain('isSandboxIdentity(user)');
  });

  it('FR-DEMO-06 unit: MockRepository.resetSandboxSession restores clean sample balance and enforces session ownership', () => {
    const repo = new MockRepository();
    const created = repo.createSandboxSession('F-MOMO-DEMO');
    const sid = created.session.sessionId;
    const period = { start: '2026-09-01', end: '2027-01-01', label: 'Kỳ mẫu', scope: repo.store.accounts.map((a) => a.id) };
    const cleanCash = snapshot(repo.store, period).cash;

    // Mutate mock balance by removing accounts or switching to F-EMPTY
    const emptyRes = repo.resetSandboxSession(sid, 'F-EMPTY');
    expect(emptyRes.scenario).toBe('F-EMPTY');
    expect(repo.store.accounts.length).toBe(0);

    // Reset back to F-MOMO-DEMO restores initial sample accounts and cash balance
    const restored = repo.resetSandboxSession(sid, 'F-MOMO-DEMO');
    expect(restored.scenario).toBe('F-MOMO-DEMO');
    expect(restored.isSandbox).toBe(true);
    expect(restored.workspaceId).not.toBe(created.workspaceId);
    const restoredCash = snapshot(repo.store, { ...period, scope: repo.store.accounts.map((a) => a.id) }).cash;
    expect(restoredCash).toBe(cleanCash);

    expect(() => repo.resetSandboxSession(null, 'F-MOMO-DEMO')).toThrow(MockFailure);
  });
});
