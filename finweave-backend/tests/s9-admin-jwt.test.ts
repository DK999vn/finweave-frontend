import assert from 'node:assert/strict';
import test from 'node:test';
import type { FastifyRequest } from 'fastify';
import { verifyCloudflareAccessHeaders } from '../src/runtime/admin-access-slo.ts';

const req = (headers: Record<string, string>) => ({ headers }) as unknown as FastifyRequest;

test('N12: rejects malformed or expired Cloudflare Access JWT synchronously', () => {
  const malformed = verifyCloudflareAccessHeaders(
    req({ 'cf-access-authenticated-user-email': 'ops@example.com', 'cf-access-jwt-assertion': 'khong-phai-jwt' }),
    { isProduction: true },
  );
  assert.equal(malformed.allowed, false);
  assert.equal(malformed.reason, 'CLOUDFLARE_ACCESS_JWT_INVALID');

  const h = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'k1' })).toString('base64url');
  const p = Buffer.from(JSON.stringify({ email: 'ops@example.com', exp: 1000 })).toString('base64url');
  const sig = Buffer.alloc(64, 1).toString('base64url');
  const expired = verifyCloudflareAccessHeaders(
    req({ 'cf-access-authenticated-user-email': 'ops@example.com', 'cf-access-jwt-assertion': `${h}.${p}.${sig}` }),
    { isProduction: true, nowSec: 2000 },
  );
  assert.equal(expired.allowed, false);

  const valid = verifyCloudflareAccessHeaders(
    req({ 'cf-access-authenticated-user-email': 'ops@example.com', 'cf-access-jwt-assertion': `${h}.${Buffer.from(JSON.stringify({ email: 'ops@example.com', exp: 9999999999 })).toString('base64url')}.${sig}` }),
    { isProduction: true, nowSec: 2000 },
  );
  assert.equal(valid.allowed, true);
  assert.equal(valid.email, 'ops@example.com');
});
