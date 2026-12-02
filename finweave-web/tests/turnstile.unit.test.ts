import { describe, expect, it, vi } from 'vitest';
import {
  setTurnstileToken,
  takeTurnstileHeader,
  TURNSTILE_ENABLED,
  TURNSTILE_HEADER,
  TURNSTILE_OPERATIONS,
} from '../src/services/turnstile';

describe('Cloudflare Turnstile helper', () => {
  it('gates only registerIdentity and requestPasswordReset operations', () => {
    expect(TURNSTILE_HEADER).toBe('X-FW-Turnstile');
    expect(TURNSTILE_OPERATIONS.has('registerIdentity')).toBe(true);
    expect(TURNSTILE_OPERATIONS.has('requestPasswordReset')).toBe(true);
    expect(TURNSTILE_OPERATIONS.has('signIn')).toBe(false);
    expect(typeof TURNSTILE_ENABLED).toBe('boolean');
  });

  it('consumes pending Turnstile token once via takeTurnstileHeader', () => {
    setTurnstileToken('tok-abc-123');
    expect(takeTurnstileHeader()).toEqual({ 'X-FW-Turnstile': 'tok-abc-123' });
    expect(takeTurnstileHeader()).toEqual({});
  });

  it('disables TURNSTILE_ENABLED when VITE_TURNSTILE_SITE_KEY is empty', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', '');
    vi.stubEnv('VITE_DATA_MODE', 'backend');
    vi.resetModules();
    const mod = await import('../src/services/turnstile');
    expect(mod.TURNSTILE_ENABLED).toBe(false);
    vi.unstubAllEnvs();
  });
});
