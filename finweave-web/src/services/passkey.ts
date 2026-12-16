import { readCsrfCookie as readCsrf } from './csrf';
import { ApiError } from './api-error';
import { API_REVISION, realCall, requestOptions, selectWorkspace } from './real-transport';

function toBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): ArrayBuffer {
  const pad = value.length % 4 === 0 ? '' : '='.repeat(4 - (value.length % 4));
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + pad;
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

function readCsrfCookie(): string | undefined {
  return readCsrf();
}

async function postWebAuthn<T = any>(path: string, body: unknown, includeCsrf = false): Promise<T> {
  const base = import.meta.env.VITE_API_URL ?? '';
  const csrf = includeCsrf ? readCsrfCookie() : undefined;
  const res = await fetch(base + path, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-FW-Contract-Revision': API_REVISION,
      'X-FW-Client': 'web',
      ...(csrf ? { 'X-FW-CSRF': csrf } : {}),
    },
    body: JSON.stringify(body),
  });
  let payload: any;
  try {
    payload = await res.json();
  } catch {
    throw new ApiError('Phản hồi WebAuthn không hợp lệ.', 'SERVICE_UNAVAILABLE', res.status || 502, true);
  }
  if (!res.ok) {
    throw new ApiError(payload?.message || 'Xác thực vân tay hoặc khuôn mặt thất bại.', payload?.code || 'CHALLENGE_INVALID', res.status);
  }
  return payload as T;
}

export async function registerPasskey(label = 'FinWeave sinh trắc học'): Promise<{ registered: boolean; credentialId: string; count: number }> {
  if (typeof window === 'undefined' || !('PublicKeyCredential' in window) || !navigator.credentials?.create) {
    throw new ApiError('Trình duyệt hiện tại chưa hỗ trợ đăng ký đăng nhập bằng vân tay hoặc khuôn mặt.', 'UNSUPPORTED');
  }
  const opts = await postWebAuthn<{
    challengeId: string;
    challenge: string;
    rp: { name: string; id: string };
    user: { id: string; email: string; name: string };
    pubKeyCredParams: Array<{ type: 'public-key'; alg: number }>;
    timeout: number;
    excludeCredentials?: Array<{ type: 'public-key'; id: string }>;
  }>('/v2/webauthn/register/options', {}, true);

  const created = await navigator.credentials.create({
    publicKey: {
      challenge: fromBase64Url(opts.challenge),
      rp: opts.rp,
      user: {
        id: new TextEncoder().encode(opts.user.id),
        name: opts.user.email,
        displayName: opts.user.name || opts.user.email,
      },
      pubKeyCredParams: opts.pubKeyCredParams,
      timeout: opts.timeout,
      authenticatorSelection: { userVerification: 'required', residentKey: 'preferred' },
      excludeCredentials: (opts.excludeCredentials ?? []).map((c) => ({ type: 'public-key', id: fromBase64Url(c.id) })),
    },
  });
  if (!created || created.type !== 'public-key') {
    throw new ApiError('Không tạo được khóa đăng nhập bằng vân tay hoặc khuôn mặt từ thiết bị.', 'CANCELLED');
  }
  const pk = created as PublicKeyCredential;
  const response = pk.response as AuthenticatorAttestationResponse & {
    getPublicKey?: () => ArrayBuffer | null;
    getAuthenticatorData?: () => ArrayBuffer;
  };
  const spki = response.getPublicKey?.();
  const authData = response.getAuthenticatorData?.();
  const attestationObject = response.attestationObject;
  if (!attestationObject && (!spki || !authData)) {
    throw new ApiError('Trình duyệt không cung cấp dữ liệu chứng thực WebAuthn hợp lệ.', 'UNSUPPORTED');
  }
  return postWebAuthn(
    '/v2/webauthn/register/verify',
    {
      challengeId: opts.challengeId,
      credentialId: pk.id,
      clientDataJSON: toBase64Url(response.clientDataJSON),
      ...(attestationObject ? { attestationObject: toBase64Url(attestationObject) } : {}),
      ...(authData ? { authenticatorData: toBase64Url(authData) } : {}),
      ...(spki ? { publicKeySpki: toBase64Url(spki) } : {}),
      label,
    },
    true,
  );
}

export async function authenticateWithPasskey(email: string) {
  if (typeof window === 'undefined' || !('PublicKeyCredential' in window) || !navigator.credentials?.get) {
    throw new ApiError('Trình duyệt hiện tại chưa hỗ trợ đăng nhập bằng vân tay hoặc khuôn mặt.', 'UNSUPPORTED');
  }
  const opts = await postWebAuthn<{
    challengeId: string;
    challenge: string;
    rpId: string;
    allowCredentials: Array<{ type: 'public-key'; id: string }>;
    timeout: number;
    userVerification?: UserVerificationRequirement;
  }>('/v2/webauthn/authenticate/options', { email });

  const asserted = await navigator.credentials.get({
    publicKey: {
      challenge: fromBase64Url(opts.challenge),
      rpId: opts.rpId,
      allowCredentials: opts.allowCredentials.map((c) => ({ type: 'public-key', id: fromBase64Url(c.id) })),
      timeout: opts.timeout,
      userVerification: opts.userVerification ?? 'required',
    },
  });
  if (!asserted || asserted.type !== 'public-key') {
    throw new ApiError('Không nhận được xác nhận vân tay hoặc khuôn mặt.', 'CANCELLED');
  }
  const pk = asserted as PublicKeyCredential;
  const response = pk.response as AuthenticatorAssertionResponse;
  const data = await postWebAuthn<{
    session: { sessionId: string; deviceId: string | null; workspaceIds: string[]; expiresAt: string };
    profile: { email: string; name: string };
    synthetic: boolean;
  }>('/v2/webauthn/authenticate/verify', {
    challengeId: opts.challengeId,
    credentialId: pk.id,
    clientDataJSON: toBase64Url(response.clientDataJSON),
    authenticatorData: toBase64Url(response.authenticatorData),
    signature: toBase64Url(response.signature),
  });

  const ids = data.session.workspaceIds;
  let workspaceId = ids[0];
  if (!workspaceId) {
    const trackingStart = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).slice(0, 4) + '-01-01';
    const w = await realCall(
      'createWorkspace',
      { trackingStart, currency: 'VND', timezone: 'Asia/Ho_Chi_Minh' },
      { workspaceId: null, mutation: requestOptions(crypto.randomUUID(), null) },
    );
    workspaceId = w.data.id;
  }
  selectWorkspace(workspaceId);
  return data;
}

export async function verifyStepUpPasskey(intentToken?: string): Promise<{ verified: boolean; passkeyProofToken: string }> {
  if (typeof window === 'undefined' || !('PublicKeyCredential' in window) || !navigator.credentials?.get) {
    throw new ApiError('Trình duyệt hiện tại chưa hỗ trợ đăng nhập bằng vân tay hoặc khuôn mặt.', 'UNSUPPORTED');
  }
  const opts = await postWebAuthn<{
    challengeId: string;
    challenge: string;
    rpId: string;
    allowCredentials: Array<{ type: 'public-key'; id: string }>;
    timeout: number;
    userVerification?: UserVerificationRequirement;
  }>('/v2/webauthn/step-up/options', {}, true);

  const asserted = await navigator.credentials.get({
    publicKey: {
      challenge: fromBase64Url(opts.challenge),
      rpId: opts.rpId,
      allowCredentials: opts.allowCredentials.map((c) => ({ type: 'public-key', id: fromBase64Url(c.id) })),
      timeout: opts.timeout,
      userVerification: opts.userVerification ?? 'required',
    },
  });
  if (!asserted || asserted.type !== 'public-key') {
    throw new ApiError('Không nhận được xác nhận vân tay hoặc khuôn mặt.', 'CANCELLED');
  }
  const pk = asserted as PublicKeyCredential;
  const response = pk.response as AuthenticatorAssertionResponse;
  return postWebAuthn<{ verified: boolean; passkeyProofToken: string }>(
    '/v2/webauthn/step-up/verify',
    {
      challengeId: opts.challengeId,
      credentialId: pk.id,
      clientDataJSON: toBase64Url(response.clientDataJSON),
      authenticatorData: toBase64Url(response.authenticatorData),
      signature: toBase64Url(response.signature),
      ...(intentToken ? { intentToken } : {}),
    },
    true,
  );
}
