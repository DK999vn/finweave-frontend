import { createHash, createPublicKey, verify as verifySignature, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Tx } from './uow.ts';
import { token, digest, seal, open, equal, publicKey } from './crypto.ts';
import { fail } from './errors.ts';

export interface PasskeyRecord {
  credentialId: string;
  publicKeySpki: string;
  signCount: number;
  epoch: number;
  rpId: string;
  createdAt: string;
  label: string;
}

interface PendingChallenge {
  challenge: string;
  purpose: 'register' | 'authenticate';
  subjectId: string;
  epoch: number;
  synthetic: boolean;
  expiresAt: number;
}

const CHALLENGES = new Map<string, PendingChallenge>();
const CHALLENGE_TTL_MS = 300_000;
const MAX_CHALLENGES = 1000;
const P256_SPKI_PREFIX = Buffer.from('3059301306072a8648ce3d020106082a8648ce3d030107034200', 'hex');

function storeFallbackChallenge(
  challengeId: string,
  challenge: string,
  purpose: 'register' | 'authenticate',
  subjectId: string,
  epoch: number,
  synthetic: boolean,
  now: number,
) {
  for (const [id, entry] of CHALLENGES) {
    if (entry.expiresAt <= now) CHALLENGES.delete(id);
  }
  while (CHALLENGES.size >= MAX_CHALLENGES) {
    const oldest = CHALLENGES.keys().next().value;
    if (!oldest) break;
    CHALLENGES.delete(oldest);
  }
  const expiresAt = now + CHALLENGE_TTL_MS;
  CHALLENGES.set(challengeId, { challenge, purpose, subjectId, epoch, synthetic, expiresAt });
  return expiresAt;
}

export async function issueWebAuthnChallengeDb(
  tx: Tx,
  pepper: Buffer,
  purpose: 'register' | 'authenticate',
  subjectId: string | null,
  epoch: number,
  synthetic = false,
) {
  const now = await tx.now();
  const challengeId = token();
  const challenge = token();
  const expiresAt = storeFallbackChallenge(challengeId, challenge, purpose, subjectId ?? '', epoch, synthetic, now);
  await tx.query(
    'INSERT INTO fw_auth.challenges(id,subject_id,purpose,nonce,code_digest,public_key,session_id,epoch,expires_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',
    [
      challengeId,
      subjectId,
      'webauthn_' + purpose,
      challenge,
      digest(pepper, 'webauthn:' + challengeId, challenge),
      synthetic ? 'synthetic' : null,
      null,
      epoch,
      new Date(expiresAt).toISOString(),
    ],
  );
  return { challengeId, challenge, expiresAt };
}

export async function consumeWebAuthnChallengeDb(
  tx: Tx,
  challengeId: unknown,
  purpose: 'register' | 'authenticate',
): Promise<{ challenge: string; subjectId: string; epoch: number; synthetic: boolean }> {
  if (typeof challengeId !== 'string' || !challengeId) fail('CHALLENGE_INVALID', 401);
  const row = await tx.one('SELECT * FROM fw_auth.challenges WHERE id=$1 FOR UPDATE', [challengeId]);
  if (row) {
    CHALLENGES.delete(challengeId);
    if (row.consumed || row.purpose !== 'webauthn_' + purpose || Number(row.attempts ?? 0) >= 5) {
      fail('CHALLENGE_INVALID', 401);
    }
    const now = await tx.now();
    if (new Date(row.expires_at).getTime() <= now) fail('CHALLENGE_EXPIRED', 401);
    await tx.query('UPDATE fw_auth.challenges SET consumed=true, attempts=attempts+1 WHERE id=$1', [challengeId]);
    return {
      challenge: String(row.nonce),
      subjectId: String(row.subject_id ?? ''),
      epoch: Number(row.epoch ?? 0),
      synthetic: row.public_key === 'synthetic',
    };
  }
  const entry = CHALLENGES.get(challengeId);
  CHALLENGES.delete(challengeId);
  if (!entry || entry.purpose !== purpose) fail('CHALLENGE_INVALID', 401);
  if (entry.expiresAt <= Date.now()) fail('CHALLENGE_EXPIRED', 401);
  return {
    challenge: entry.challenge,
    subjectId: entry.subjectId,
    epoch: entry.epoch,
    synthetic: entry.synthetic,
  };
}

export function syntheticCredentialId(pepper: Buffer, email: string): string {
  return Buffer.from(digest(pepper, 'webauthn-synthetic-cred', email), 'hex').toString('base64url');
}

export async function loadPasskeys(
  tx: Tx,
  stateDir: string,
  replayKey: Buffer,
  profile: string,
  subjectId: string,
  currentEpoch: number,
): Promise<PasskeyRecord[]> {
  const row = await tx.one(
    "SELECT body FROM fw_auth.replays WHERE scope=$1 AND operation='webauthn_passkeys' AND key=$2",
    ['passkeys:' + subjectId, String(currentEpoch)],
  );
  if (row && typeof row.body === 'string') {
    const records = open<PasskeyRecord[]>(replayKey, row.body, `passkeys:${profile}:${subjectId}`);
    return Array.isArray(records) ? records.filter((r) => r && r.epoch === currentEpoch) : [];
  }
  const filePath = resolve(stateDir, `passkeys-${profile}-${subjectId}.json`);
  try {
    const raw = await readFile(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.sealed !== 'string') return [];
    const records = open<PasskeyRecord[]>(replayKey, parsed.sealed, `passkeys:${profile}:${subjectId}`);
    if (!Array.isArray(records)) return [];
    return records.filter((r) => r && r.epoch === currentEpoch);
  } catch (err: any) {
    if (err?.code === 'ENOENT') return [];
    throw err;
  }
}

export async function savePasskeys(
  tx: Tx,
  stateDir: string,
  replayKey: Buffer,
  pepper: Buffer,
  profile: string,
  subjectId: string,
  currentEpoch: number,
  records: PasskeyRecord[],
): Promise<void> {
  const sealed = seal(replayKey, records, `passkeys:${profile}:${subjectId}`);
  const dig = digest(pepper, 'passkeys', sealed);
  await tx.query(
    "INSERT INTO fw_auth.replays(scope,operation,key,digest,body,expires_at) VALUES($1,'webauthn_passkeys',$2,$3,$4,'9999-12-31T23:59:59.000Z') ON CONFLICT(scope,operation,key) DO UPDATE SET digest=excluded.digest,body=excluded.body,expires_at=excluded.expires_at",
    ['passkeys:' + subjectId, String(currentEpoch), dig, sealed],
  );
  await mkdir(stateDir, { recursive: true }).catch(() => {}); // M02: Postgres (fw_auth.replays) là bản chính; file phụ hỏng thì bỏ qua
  const filePath = resolve(stateDir, `passkeys-${profile}-${subjectId}.json`);
  await writeFile(filePath, JSON.stringify({ v: 1, sealed }, null, 2) + '\n', { mode: 0o600 }).catch(() => {});
}

export function decodeCborItem(buf: Buffer, offset = 0): { value: any; next: number } {
  if (offset >= buf.length) throw Error('CBOR_EOF');
  const head = buf[offset++]!;
  const major = head >> 5;
  const add = head & 0x1f;
  const readArg = (): number => {
    if (add < 24) return add;
    if (add === 24) {
      if (offset + 1 > buf.length) throw Error('CBOR_EOF');
      const v = buf.readUInt8(offset);
      offset += 1;
      return v;
    }
    if (add === 25) {
      if (offset + 2 > buf.length) throw Error('CBOR_EOF');
      const v = buf.readUInt16BE(offset);
      offset += 2;
      return v;
    }
    if (add === 26) {
      if (offset + 4 > buf.length) throw Error('CBOR_EOF');
      const v = buf.readUInt32BE(offset);
      offset += 4;
      return v;
    }
    if (add === 27) {
      if (offset + 8 > buf.length) throw Error('CBOR_EOF');
      const v = Number(buf.readBigUInt64BE(offset));
      offset += 8;
      return v;
    }
    throw Error('CBOR_UNSUPPORTED_ARG');
  };

  if (major === 0) return { value: readArg(), next: offset };
  if (major === 1) return { value: -1 - readArg(), next: offset };
  if (major === 2) {
    const len = readArg();
    if (offset + len > buf.length) throw Error('CBOR_EOF');
    const slice = buf.subarray(offset, offset + len);
    return { value: slice, next: offset + len };
  }
  if (major === 3) {
    const len = readArg();
    if (offset + len > buf.length) throw Error('CBOR_EOF');
    const str = buf.subarray(offset, offset + len).toString('utf8');
    return { value: str, next: offset + len };
  }
  if (major === 4) {
    const len = readArg();
    const arr: any[] = [];
    for (let i = 0; i < len; i++) {
      const item = decodeCborItem(buf, offset);
      arr.push(item.value);
      offset = item.next;
    }
    return { value: arr, next: offset };
  }
  if (major === 5) {
    const len = readArg();
    const map = new Map<any, any>();
    for (let i = 0; i < len; i++) {
      const k = decodeCborItem(buf, offset);
      const v = decodeCborItem(buf, k.next);
      offset = v.next;
      map.set(k.value, v.value);
    }
    return { value: map, next: offset };
  }
  if (major === 6) {
    readArg();
    return decodeCborItem(buf, offset);
  }
  if (major === 7) {
    if (add === 20) return { value: false, next: offset };
    if (add === 21) return { value: true, next: offset };
    if (add === 22 || add === 23) return { value: null, next: offset };
    readArg();
    return { value: null, next: offset };
  }
  throw Error('CBOR_UNSUPPORTED');
}

function encodeCborBytesHeader(majorPrefix: number, len: number): Buffer {
  if (len < 24) return Buffer.from([majorPrefix | len]);
  if (len < 256) return Buffer.from([majorPrefix | 24, len]);
  const out = Buffer.alloc(3);
  out[0] = majorPrefix | 25;
  out.writeUInt16BE(len, 1);
  return out;
}

export function buildAttestedAuthData(
  rpId: string,
  signCount: number,
  credentialIdBase64Url: string,
  spkiBase64Url: string,
  flags = 0x45,
): Buffer {
  const spkiBuf = Buffer.from(spkiBase64Url, 'base64url');
  if (spkiBuf.length !== 91 || !spkiBuf.subarray(0, 26).equals(P256_SPKI_PREFIX) || spkiBuf[26] !== 0x04) {
    throw Error('INVALID_P256_SPKI');
  }
  const x = spkiBuf.subarray(27, 59);
  const y = spkiBuf.subarray(59, 91);
  const rpHash = createHash('sha256').update(rpId).digest();
  const headerTail = Buffer.alloc(5);
  headerTail[0] = flags;
  headerTail.writeUInt32BE(signCount, 1);
  const credIdBuf = Buffer.from(credentialIdBase64Url, 'base64url');
  const credLenBuf = Buffer.alloc(2);
  credLenBuf.writeUInt16BE(credIdBuf.length, 0);
  const coseKey = Buffer.concat([
    Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20]),
    x,
    Buffer.from([0x22, 0x58, 0x20]),
    y,
  ]);
  return Buffer.concat([rpHash, headerTail, Buffer.alloc(16), credLenBuf, credIdBuf, coseKey]);
}

export function encodeCborAttestationObject(authData: Buffer): Buffer {
  return Buffer.concat([
    Buffer.from([0xa3, 0x63]),
    Buffer.from('fmt'),
    Buffer.from([0x64]),
    Buffer.from('none'),
    Buffer.from([0x67]),
    Buffer.from('attStmt'),
    Buffer.from([0xa0, 0x68]),
    Buffer.from('authData'),
    encodeCborBytesHeader(0x40, authData.length),
    authData,
  ]);
}

function decodeClientData(clientDataJSON: unknown, expectedType: string, expectedChallenge: string, expectedOrigin: string): Buffer {
  if (typeof clientDataJSON !== 'string' || !clientDataJSON) fail('BAD_REQUEST', 400);
  let bytes: Buffer;
  let parsed: any;
  try {
    bytes = Buffer.from(clientDataJSON, 'base64url');
    parsed = JSON.parse(bytes.toString('utf8'));
  } catch {
    fail('BAD_REQUEST', 400);
  }
  if (!parsed || parsed.type !== expectedType) fail('FORBIDDEN', 403);
  if (typeof parsed.challenge !== 'string' || !equal(parsed.challenge, expectedChallenge)) fail('CHALLENGE_INVALID', 401);
  if (parsed.origin !== expectedOrigin) fail('FORBIDDEN', 403);
  return bytes;
}

function parseAuthenticatorDataBuffer(authData: Buffer, expectedOrigin: string) {
  if (authData.length < 37) fail('BAD_REQUEST', 400);
  const rpId = new URL(expectedOrigin).hostname;
  const expectedRpIdHash = createHash('sha256').update(rpId).digest();
  if (!timingSafeEqual(authData.subarray(0, 32), expectedRpIdHash)) fail('FORBIDDEN', 403);
  // Require both UP (0x01) and UV (0x04) bits.
  if ((authData[32]! & 0x05) !== 0x05) fail('FORBIDDEN', 403);
  const signCount = authData.readUInt32BE(33);
  return { authData, rpId, signCount };
}

export function verifyWebAuthnRegistration(
  input: {
    credentialId?: unknown;
    clientDataJSON?: unknown;
    attestationObject?: unknown;
    authenticatorData?: unknown;
    publicKeySpki?: unknown;
    label?: unknown;
  },
  expectedChallenge: string,
  expectedOrigin: string,
  epoch: number,
): PasskeyRecord {
  if (typeof input.credentialId !== 'string' || !/^[A-Za-z0-9_-]{16,256}$/.test(input.credentialId)) {
    fail('BAD_REQUEST', 400);
  }
  decodeClientData(input.clientDataJSON, 'webauthn.create', expectedChallenge, expectedOrigin);

  let rawAuthData: Buffer | undefined;
  if (typeof input.attestationObject === 'string' && input.attestationObject) {
    let attObj: any;
    try {
      attObj = decodeCborItem(Buffer.from(input.attestationObject, 'base64url')).value;
    } catch {
      fail('BAD_REQUEST', 400);
    }
    if (!(attObj instanceof Map) || !Buffer.isBuffer(attObj.get('authData'))) fail('FORBIDDEN', 403);
    rawAuthData = attObj.get('authData') as Buffer;
    if (typeof input.authenticatorData === 'string' && input.authenticatorData) {
      if (!rawAuthData.equals(Buffer.from(input.authenticatorData, 'base64url'))) fail('FORBIDDEN', 403);
    }
  } else if (typeof input.authenticatorData === 'string' && input.authenticatorData) {
    rawAuthData = Buffer.from(input.authenticatorData, 'base64url');
  } else {
    fail('BAD_REQUEST', 400);
  }

  const { authData, rpId, signCount } = parseAuthenticatorDataBuffer(rawAuthData, expectedOrigin);
  if ((authData[32]! & 0x40) === 0 || authData.length < 55) fail('FORBIDDEN', 403);
  const credIdLen = authData.readUInt16BE(53);
  if (credIdLen < 16 || credIdLen > 1023 || authData.length <= 55 + credIdLen) fail('FORBIDDEN', 403);
  const attestedCredId = authData.subarray(55, 55 + credIdLen).toString('base64url');
  if (attestedCredId !== input.credentialId) fail('FORBIDDEN', 403);

  let coseKey: any;
  try {
    coseKey = decodeCborItem(authData, 55 + credIdLen).value;
  } catch {
    fail('BAD_REQUEST', 400);
  }
  if (!(coseKey instanceof Map) || coseKey.get(1) !== 2 || coseKey.get(3) !== -7 || coseKey.get(-1) !== 1) {
    fail('FORBIDDEN', 403);
  }
  const x = coseKey.get(-2);
  const y = coseKey.get(-3);
  if (!Buffer.isBuffer(x) || x.length !== 32 || !Buffer.isBuffer(y) || y.length !== 32) {
    fail('FORBIDDEN', 403);
  }
  const attestedSpki = Buffer.concat([P256_SPKI_PREFIX, Buffer.from([0x04]), x, y]).toString('base64url');
  publicKey(attestedSpki);
  if (typeof input.publicKeySpki === 'string' && input.publicKeySpki && input.publicKeySpki !== attestedSpki) {
    fail('FORBIDDEN', 403);
  }

  const label = typeof input.label === 'string' && input.label.trim() ? input.label.trim().slice(0, 60) : 'FinWeave Passkey';
  return {
    credentialId: input.credentialId,
    publicKeySpki: attestedSpki,
    signCount,
    epoch,
    rpId,
    createdAt: new Date().toISOString(),
    label,
  };
}

export function verifyWebAuthnAssertion(
  input: {
    credentialId?: unknown;
    clientDataJSON?: unknown;
    authenticatorData?: unknown;
    signature?: unknown;
  },
  expectedChallenge: string,
  expectedOrigin: string,
  record: PasskeyRecord,
): number {
  if (typeof input.credentialId !== 'string' || input.credentialId !== record.credentialId) {
    fail('CHALLENGE_INVALID', 401);
  }
  const clientDataBytes = decodeClientData(input.clientDataJSON, 'webauthn.get', expectedChallenge, expectedOrigin);
  if (typeof input.authenticatorData !== 'string' || !input.authenticatorData) fail('BAD_REQUEST', 400);
  const { authData, signCount: newSignCount } = parseAuthenticatorDataBuffer(
    Buffer.from(input.authenticatorData, 'base64url'),
    expectedOrigin,
  );
  if (record.signCount > 0 || newSignCount > 0) {
    if (newSignCount <= record.signCount) fail('CHALLENGE_INVALID', 401);
  }
  if (typeof input.signature !== 'string' || !input.signature) fail('CHALLENGE_INVALID', 401);
  const clientDataHash = createHash('sha256').update(clientDataBytes).digest();
  const signedData = Buffer.concat([authData, clientDataHash]);
  const key = createPublicKey({
    key: Buffer.from(record.publicKeySpki, 'base64url'),
    format: 'der',
    type: 'spki',
  });
  const sigBuf = Buffer.from(input.signature, 'base64url');
  let valid = sigBuf.length > 0 && verifySignature('sha256', signedData, key, sigBuf);
  if (!valid && sigBuf.length === 64) {
    valid = verifySignature('sha256', signedData, { key, dsaEncoding: 'ieee-p1363' }, sigBuf);
  }
  if (!valid) fail('CHALLENGE_INVALID', 401);
  return newSignCount;
}
