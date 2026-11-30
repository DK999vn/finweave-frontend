// P4-03 (G-08, security-design §4.3, FR-AUTH-01):
// Chinh sach mat khau: chuan hoa NFKC (15..128 ky tu Unicode), danh sach chan 100.000 mat khau
// pho bien, tu ngu canh (finweave, email local-part >= 4 ky tu), Pwned Passwords k-anonymity
// (timeout 1.5s, Add-Padding: true, fail-open co log khi dich vu ngoai loi).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fail } from './errors.ts';

export const PASSWORD_MIN_LENGTH = 15;
export const PASSWORD_MAX_LENGTH = 128;
export const PASSWORD_MAX_UTF8_BYTES = 1024;
export const PWNED_TIMEOUT_MS = 1500;
export const DEFAULT_PWNED_RANGE_API = 'https://api.pwnedpasswords.com/range';
export const PASSWORD_BREACHED_MESSAGE =
  'Mật khẩu này từng bị lộ ở trang khác nên dễ bị đoán. Bạn chọn mật khẩu khác nhé.';

export type PasswordLogger = (entry: Record<string, unknown>) => void;

export interface PwnedCheckOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  apiBaseUrl?: string;
  logger?: PasswordLogger;
}

export interface PwnedCheckResult {
  breached: boolean;
  count: number;
  skipped?: boolean;
  reason?: string;
}

let cachedBlocklist: Set<string> | null = null;

export function loadCommonPasswordSet(): Set<string> {
  if (cachedBlocklist) return cachedBlocklist;
  const gz = readFileSync(new URL('./data/common-passwords.txt.gz', import.meta.url));
  const raw = gunzipSync(gz).toString('utf8');
  const set = new Set<string>();
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim().toLowerCase();
    if (trimmed) set.add(trimmed);
  }
  cachedBlocklist = set;
  return set;
}

/**
 * Normalize input with NFKC and validate NIST SP 800-63B-4 length bounds (15..128 Unicode code points).
 */
export function normalizePasswordInput(value: string): string {
  if (typeof value !== 'string') fail('PASSWORD_POLICY');
  const normalized = value.normalize('NFKC');
  const codePointLen = [...normalized].length;
  if (
    codePointLen < PASSWORD_MIN_LENGTH ||
    codePointLen > PASSWORD_MAX_LENGTH ||
    Buffer.byteLength(normalized, 'utf8') > PASSWORD_MAX_UTF8_BYTES
  ) {
    fail('PASSWORD_POLICY');
  }
  return normalized;
}

export function checkContextualAndBlocklist(
  normalized: string,
  email?: string,
): { ok: true } | { ok: false; reason: 'COMMON_PASSWORD' | 'CONTAINS_BRAND' | 'CONTAINS_EMAIL_LOCAL' } {
  const lower = normalized.toLowerCase();
  if (lower.includes('finweave')) {
    return { ok: false, reason: 'CONTAINS_BRAND' };
  }
  if (email) {
    const at = email.indexOf('@');
    const localPart = (at > 0 ? email.slice(0, at) : '').trim().toLowerCase();
    if (localPart.length >= 4 && lower.includes(localPart)) {
      return { ok: false, reason: 'CONTAINS_EMAIL_LOCAL' };
    }
  }
  if (loadCommonPasswordSet().has(lower)) {
    return { ok: false, reason: 'COMMON_PASSWORD' };
  }
  return { ok: true };
}

export async function checkPwnedPassword(
  normalized: string,
  opts: PwnedCheckOptions = {},
): Promise<PwnedCheckResult> {
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch;
  const timeoutMs = opts.timeoutMs ?? PWNED_TIMEOUT_MS;
  const apiBaseUrl = (opts.apiBaseUrl ?? DEFAULT_PWNED_RANGE_API).replace(/\/+$/, '');
  const logger: PasswordLogger = opts.logger ?? (entry => console.warn(JSON.stringify(entry)));
  const startedAt = Date.now();

  const sha1 = createHash('sha1').update(normalized, 'utf8').digest('hex').toUpperCase();
  const prefix = sha1.slice(0, 5);
  const suffix = sha1.slice(5);

  try {
    const res = await fetchImpl(`${apiBaseUrl}/${prefix}`, {
      method: 'GET',
      headers: {
        'Add-Padding': 'true',
        'User-Agent': 'FinWeave-PasswordPolicy/1.0',
      },
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (!res.ok) {
      logger({
        level: 'warn',
        event: 'pwned_passwords_check_failed',
        reason: `HTTP_${res.status}`,
        elapsedMs: Date.now() - startedAt,
      });
      return { breached: false, count: 0, skipped: true, reason: `HTTP_${res.status}` };
    }

    const body = await res.text();
    for (const rawLine of body.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line) continue;
      const colon = line.indexOf(':');
      if (colon <= 0) continue;
      const candSuffix = line.slice(0, colon).trim().toUpperCase();
      const count = Number(line.slice(colon + 1).trim());
      if (candSuffix === suffix && Number.isFinite(count) && count > 0) {
        return { breached: true, count };
      }
    }
    return { breached: false, count: 0 };
  } catch (err) {
    const reason = err instanceof Error && err.name === 'TimeoutError' ? 'TIMEOUT' : 'NETWORK_ERROR';
    logger({
      level: 'warn',
      event: 'pwned_passwords_check_failed',
      reason,
      elapsedMs: Date.now() - startedAt,
    });
    return { breached: false, count: 0, skipped: true, reason };
  }
}

export async function validateNewPassword(
  value: string,
  opts: {
    email?: string;
    runPwnedCheck?: boolean;
    pwnedChecker?: typeof checkPwnedPassword;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
    apiBaseUrl?: string;
    logger?: PasswordLogger;
  } = {},
): Promise<string> {
  const normalized = normalizePasswordInput(value);
  const localCheck = checkContextualAndBlocklist(normalized, opts.email);
  if (!localCheck.ok) {
    fail('PASSWORD_POLICY');
  }

  if (opts.runPwnedCheck) {
    const checker = opts.pwnedChecker ?? checkPwnedPassword;
    const result = await checker(normalized, {
      fetchImpl: opts.fetchImpl,
      timeoutMs: opts.timeoutMs,
      apiBaseUrl: opts.apiBaseUrl,
      logger: opts.logger,
    });
    if (result.breached) {
      fail('PASSWORD_POLICY');
    }
  }

  return normalized;
}
