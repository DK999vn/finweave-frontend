import { isIP } from 'node:net';
import { edgeSecrets, headerValue, matchesEdgeSecret } from './edge-auth.ts';

/**
 * Client IP for rate limiting. The edge gateway forwards the visitor IP in X-FW-Client-IP, authenticated by
 * X-FW-Edge-Auth (FW_EDGE_SHARED_SECRET, or FW_EDGE_SHARED_SECRET_PREVIOUS while rotating).
 * - Local / Cloudflare Tunnel: every request arrives from loopback, so the header is trusted only from loopback.
 * - Production (Cloud Run, P1-10): requests arrive from Google's front end, never loopback, and the backend already
 *   rejects any request without a valid X-FW-Edge-Auth, so a valid secret is enough.
 */
export function clientIp(http: { ip: string; headers: Record<string, string | string[] | undefined> }): string {
  const loopback = http.ip === '127.0.0.1' || http.ip === '::1' || http.ip === '::ffff:127.0.0.1';
  const trustedSource = loopback || process.env.FW_MODE === 'production';
  if (trustedSource && matchesEdgeSecret(headerValue(http.headers, 'x-fw-edge-auth'), edgeSecrets())) {
    const forwarded = headerValue(http.headers, 'x-fw-client-ip');
    if (isIP(forwarded)) return forwarded;
  }
  return http.ip;
}
/** /24 for IPv4, /64 for IPv6. */
export function ipBucket(http: { ip: string; headers: Record<string, string | string[] | undefined> }): string {
  const ip = clientIp(http);
  return ip.includes('.') ? ip.split('.').slice(0, 3).join('.') : ip.split(':').slice(0, 4).join(':');
}
