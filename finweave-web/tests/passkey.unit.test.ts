import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authenticateWithPasskey, registerPasskey } from '../src/services/passkey';
import { activeWorkspace, selectWorkspace } from '../src/services/real-transport';

const toBuf = (text: string) => new TextEncoder().encode(text).buffer;

describe('WebAuthn Passkey client service', () => {
  beforeEach(() => {
    selectWorkspace(null);
    vi.stubGlobal('window', { PublicKeyCredential: class {} });
    vi.stubGlobal('document', { cookie: 'fw_test_csrf=csrf%2Dtok%2D123' });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    selectWorkspace(null);
  });

  it('registerPasskey requests userVerification=required and sends attestationObject with X-FW-CSRF', async () => {
    const calls: Array<{ url: string; headers: Record<string, string>; body: any }> = [];
    vi.stubGlobal('fetch', async (url: string, init: any) => {
      const parsed = JSON.parse(String(init.body));
      calls.push({ url, headers: init.headers, body: parsed });
      if (url.endsWith('/v2/webauthn/register/options')) {
        return new Response(
          JSON.stringify({
            challengeId: 'ch_reg_1',
            challenge: 'Y2hhbGxlbmdlLTE',
            rp: { name: 'FinWeave', id: 'finweave.pages.dev' },
            user: { id: 'u1', email: 'u1@example.com', name: 'Owner' },
            pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
            timeout: 60000,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ registered: true, credentialId: 'cred_virtual_123456', count: 1 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    let capturedCreationOptions: any;
    vi.stubGlobal('navigator', {
      credentials: {
        create: async (opts: any) => {
          capturedCreationOptions = opts;
          return {
            type: 'public-key',
            id: 'cred_virtual_123456',
            response: {
              clientDataJSON: toBuf('{"type":"webauthn.create"}'),
              attestationObject: toBuf('mock-cbor-attestation'),
              getAuthenticatorData: () => toBuf('mock-auth-data'),
              getPublicKey: () => toBuf('mock-spki-key'),
            },
          };
        },
      },
    });

    const result = await registerPasskey('My Hardware Key');
    expect(result).toEqual({ registered: true, credentialId: 'cred_virtual_123456', count: 1 });
    expect(capturedCreationOptions.publicKey.authenticatorSelection.userVerification).toBe('required');
    expect(calls).toHaveLength(2);
    expect(calls[0]!.headers['X-FW-CSRF']).toBe('csrf-tok-123');
    expect(calls[1]!.url).toBe('/v2/webauthn/register/verify');
    expect(calls[1]!.body.attestationObject).toBeTruthy();
    expect(calls[1]!.body.label).toBe('My Hardware Key');
  });

  it('authenticateWithPasskey enforces userVerification=required and selects workspace on verified assertion', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(url);
      if (url.endsWith('/v2/webauthn/authenticate/options')) {
        return new Response(
          JSON.stringify({
            challengeId: 'ch_auth_1',
            challenge: 'Y2hhbGxlbmdlLTIA',
            rpId: 'finweave.pages.dev',
            allowCredentials: [{ type: 'public-key', id: 'cred_virtual_123456' }],
            timeout: 60000,
            userVerification: 'required',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          session: { sessionId: 'sess_1', deviceId: null, workspaceIds: ['W-REAL-1'], expiresAt: '2026-12-01T00:00:00Z' },
          profile: { email: 'u1@example.com', name: 'Owner' },
          synthetic: false,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    let capturedRequestOptions: any;
    vi.stubGlobal('navigator', {
      credentials: {
        get: async (opts: any) => {
          capturedRequestOptions = opts;
          return {
            type: 'public-key',
            id: 'cred_virtual_123456',
            response: {
              clientDataJSON: toBuf('{"type":"webauthn.get"}'),
              authenticatorData: toBuf('mock-assert-auth-data'),
              signature: toBuf('mock-ecdsa-signature'),
            },
          };
        },
      },
    });

    const data = await authenticateWithPasskey('u1@example.com');
    expect(capturedRequestOptions.publicKey.userVerification).toBe('required');
    expect(calls).toEqual(['/v2/webauthn/authenticate/options', '/v2/webauthn/authenticate/verify']);
    expect(data.session.sessionId).toBe('sess_1');
    expect(activeWorkspace()).toBe('W-REAL-1');
  });
});
