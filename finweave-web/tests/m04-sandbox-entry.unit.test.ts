import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEMO_SUGGESTION_PROMPTS } from '../src/features/Assistant';
import { isSandboxIdentity } from '../src/features/Auth';
import { MockRepository } from '../src/mocks/repository';

describe('M04-T01 sandbox entry and workspace isolation', () => {
  it('FR-DEMO-01 unit: exposes the 3 exact suggestion prompts and binds chips to draft only', () => {
    expect(DEMO_SUGGESTION_PROMPTS).toEqual([
      'Trưa ăn phở 45k',
      'Tháng này mình tiêu ăn uống bao nhiêu?',
      'Mua tai nghe 2,9 triệu bây giờ có ổn không?',
    ]);

    const assistantSource = readFileSync(
      resolve(__dirname, '../src/features/Assistant.tsx'),
      'utf8',
    );
    expect(assistantSource).toContain('data-testid="sandbox-suggestions"');
    expect(assistantSource).toContain('data-testid="sandbox-suggestion-chip"');
    expect(assistantSource).toContain('onClick={()=>chat.setDraft(text)}');
  });

  it('FR-DEMO-01 unit: isSandboxIdentity identifies sandbox flag and @sandbox.finweave.demo', () => {
    expect(isSandboxIdentity(null)).toBe(false);
    expect(
      isSandboxIdentity({
        email: 'judge@sandbox.finweave.demo',
        name: 'Khách',
        expiresAt: Date.now() + 60_000,
        deviceId: null,
        role: 'owner',
        synthetic: true,
      }),
    ).toBe(true);
    expect(
      isSandboxIdentity({
        email: 'demo@finweave.local',
        name: 'Khách',
        expiresAt: Date.now() + 60_000,
        deviceId: null,
        role: 'owner',
        synthetic: true,
        isSandbox: true,
      }),
    ).toBe(true);
    expect(
      isSandboxIdentity({
        email: 'owner@finweave.test',
        name: 'Owner',
        expiresAt: Date.now() + 60_000,
        deviceId: null,
        role: 'owner',
        synthetic: true,
      }),
    ).toBe(false);
  });

  it('FR-DEMO-02 & FR-DEMO-04 unit: MockRepository.createSandboxSession isolates workspaces and defaults voice consent to off', () => {
    const repoA = new MockRepository();
    const first = repoA.createSandboxSession('F-MOMO-DEMO');
    const second = repoA.createSandboxSession('F-BASE', ['transaction_analysis', 'voice_recording']);

    expect(first.isSandbox).toBe(true);
    expect(first.seeded).toBe(true);
    expect(first.scenario).toBe('F-MOMO-DEMO');
    expect(first.aiPermissionTier).toBe('co_pilot');
    expect(first.consents).toEqual(['transaction_analysis', 'ocr_receipts']);
    expect(second.scenario).toBe('F-BASE');
    expect(second.consents).toEqual(['transaction_analysis', 'voice_recording']);
    expect(first.workspaceId).not.toBe(second.workspaceId);
    expect(first.session.sessionId).not.toBe(second.session.sessionId);
    expect(first.session.workspaceIds).toContain(first.workspaceId);
  });
});
